import { isMobileBrowser } from '../environment/utils';
import JitsiMeetJS, { JitsiTrackErrors, browser } from '../lib-jitsi-meet';
import { gumPending, setAudioMuted } from '../media/actions';
import { MEDIA_TYPE } from '../media/constants';
import { getStartWithAudioMuted } from '../media/functions';
import { IGUMPendingState } from '../media/types';
import { toState } from '../redux/functions';
import {
    getUserSelectedCameraDeviceId,
    getUserSelectedMicDeviceId
} from '../settings/functions.web';

import { getCameraFacingMode } from './functions.any';
import loadEffects from './loadEffects';
import logger from './logger';
import { resetPrejoinDeviceConfiguration } from '../../prejoin/actions.web';

export * from './functions.any';

/**
 * Create local tracks of specific types.
 *
 * @param {Object} options - The options with which the local tracks are to be
 * created.
 * @param {string|null} [options.cameraDeviceId] - Camera device id or
 * {@code undefined} to use app's settings.
 * @param {string[]} options.devices - Required track types such as 'audio'
 * and/or 'video'.
 * @param {string|null} [options.micDeviceId] - Microphone device id or
 * {@code undefined} to use app's settings.
 * @param {number|undefined} [oprions.timeout] - A timeout for JitsiMeetJS.createLocalTracks used to create the tracks.
 * @param {boolean} [options.firePermissionPromptIsShownEvent] - Whether lib-jitsi-meet
 * should check for a {@code getUserMedia} permission prompt and fire a
 * corresponding event.
 * @param {IStore} store - The redux store in the context of which the function
 * is to execute and from which state such as {@code config} is to be retrieved.
 * @returns {Promise<JitsiLocalTrack[]>}
 */
export function createLocalTracksF(options = {}, store) {
    let { cameraDeviceId, micDeviceId } = options;
    const {
        desktopSharingSourceDevice,
        desktopSharingSources,
        firePermissionPromptIsShownEvent,
        skipEffects,
        timeout
    } = options;

    // TODO The app's settings should go in the redux store and then the
    // reliance on the global variable APP will go away.
    store = store || APP.store; // eslint-disable-line no-param-reassign

    const state = store.getState();

    if (typeof cameraDeviceId === 'undefined' || cameraDeviceId === null) {
        cameraDeviceId = getUserSelectedCameraDeviceId(state);
    }
    if (typeof micDeviceId === 'undefined' || micDeviceId === null) {
        micDeviceId = getUserSelectedMicDeviceId(state);
    }

    const {
        desktopSharingFrameRate,
        firefox_fake_device, // eslint-disable-line camelcase
        resolution
    } = state['features/base/config'];
    const constraints = options.constraints ?? state['features/base/config'].constraints;
    const effectsPromise = skipEffects
        ? Promise.resolve([])
        : loadEffects(store);

    return (
        effectsPromise.then((effectsArray) => {
            // Filter any undefined values returned by Promise.resolve().
            const effects = effectsArray.filter(effect => Boolean(effect));

            return JitsiMeetJS.createLocalTracks(
                {
                    cameraDeviceId,
                    constraints,
                    desktopSharingFrameRate,
                    desktopSharingSourceDevice,
                    desktopSharingSources,

                    // Copy array to avoid mutations inside library.
                    devices: options.devices?.slice(0),
                    effects,
                    facingMode: options.facingMode || getCameraFacingMode(state),
                    firefox_fake_device, // eslint-disable-line camelcase
                    firePermissionPromptIsShownEvent,
                    micDeviceId,
                    resolution,
                    timeout
                })
            .catch((err) => {
                logger.error('Failed to create local tracks', options.devices, err);

                return Promise.reject(err);
            });
        }));
}

/**
 * Creates initial audio/video tracks for prejoin.
 * On desktop, audio and video are requested in parallel because combined
 * getUserMedia is slow on some built-in device stacks (e.g. Windows ultrabooks).
 *
 * @param {Object} options - Track creation options.
 * @param {boolean} options.requestedAudio - Whether audio is requested.
 * @param {boolean} options.requestedVideo - Whether video is requested.
 * @param {number} options.timeout - GUM timeout in ms.
 * @param {boolean} [options.firePermissionPromptIsShownEvent] - Whether to fire the permission prompt event.
 * @param {boolean} [options.skipEffects] - Whether to skip loading stream effects before GUM.
 * @param {Object} store - Redux store.
 * @param {Object} errors - Mutable errors object to populate on failure.
 * @returns {Promise<Array>}
 */
export function createInitialLocalTracksF(
        {
            requestedAudio,
            requestedVideo,
            timeout,
            firePermissionPromptIsShownEvent = true,
            skipEffects = true
        },
        store,
        errors = {}) {
    const gumOptions = {
        timeout,
        firePermissionPromptIsShownEvent,
        skipEffects
    };

    const createSeparateTracks = () => {
        const gUMPromises = [];

        if (requestedAudio) {
            gUMPromises.push(createLocalTracksF({
                ...gumOptions,
                devices: [ MEDIA_TYPE.AUDIO ]
            }, store));
        }

        if (requestedVideo) {
            gUMPromises.push(createLocalTracksF({
                ...gumOptions,
                devices: [ MEDIA_TYPE.VIDEO ]
            }, store));
        }

        return Promise.allSettled(gUMPromises).then(results => {
            const tracks = [];
            let errorMsg;

            results.forEach((result, idx) => {
                if (result.status === 'fulfilled') {
                    tracks.push(...result.value);
                } else {
                    errorMsg = result.reason;
                    const isAudio = requestedAudio && (!requestedVideo || idx === 0);

                    logger.error(`${isAudio ? 'Audio' : 'Video'} track creation failed with error ${errorMsg}`);
                    if (isAudio) {
                        errors.audioOnlyError = errorMsg;
                    } else {
                        errors.videoOnlyError = errorMsg;
                    }
                }
            });

            if (errors.audioOnlyError && errors.videoOnlyError) {
                errors.audioAndVideoError = errorMsg;
            }

            return tracks;
        });
    };

    if (requestedAudio && requestedVideo && !browser.isMobileDevice()) {
        return createSeparateTracks();
    }

    const devices = [];

    if (requestedAudio) {
        devices.push(MEDIA_TYPE.AUDIO);
    }
    if (requestedVideo) {
        devices.push(MEDIA_TYPE.VIDEO);
    }

    return createLocalTracksF({
        ...gumOptions,
        devices
    }).catch(async error => {
        if (error.name === JitsiTrackErrors.TIMEOUT && !browser.isElectron()) {
            errors.audioAndVideoError = error;

            return [];
        }

        return createSeparateTracks();
    });
}

/**
 * Applies stream effects to local tracks after they have been created.
 * Used to avoid blocking initial getUserMedia on effect model loading.
 *
 * @param {Array} tracks - The local Jitsi tracks.
 * @param {Object} store - Redux store.
 * @returns {Promise<void>}
 */
export async function applyDeferredStreamEffects(tracks, store) {
    const effects = (await loadEffects(store)).filter(effect => Boolean(effect));

    if (!effects.length) {
        return;
    }

    await Promise.all(tracks.map(async track => {
        const effect = effects.find(e => e.isEnabled(track));

        if (!effect) {
            return;
        }

        try {
            await track.setEffect(effect);
        } catch (error) {
            logger.error('Failed to apply deferred stream effect', error);
        }
    }));
}

/**
 * Returns an object containing a promise which resolves with the created tracks and the errors resulting from that
 * process.
 *
 * @returns {Promise<JitsiLocalTrack[]>}
 *
 * @todo Refactor to not use APP.
 */
export function createPrejoinTracks() {
    const errors = {};
    const initialDevices = [ MEDIA_TYPE.AUDIO ];
    const requestedAudio = true;
    let requestedVideo = false;
    const { startAudioOnly, startWithVideoMuted } = APP.store.getState()['features/base/settings'];
    const startWithAudioMuted = getStartWithAudioMuted(APP.store.getState());

    // On Electron there is no permission prompt for granting permissions. That's why we don't need to
    // spend much time displaying the overlay screen. If GUM is not resolved within 15 seconds it will
    // probably never resolve.
    const timeout = browser.isElectron() ? 15000 : 60000;

    // Always get a handle on the audio input device so that we have statistics even if the user joins the
    // conference muted. Previous implementation would only acquire the handle when the user first unmuted,
    // which would results in statistics ( such as "No audio input" or "Are you trying to speak?") being available
    // only after that point.
    if (startWithAudioMuted) {
        APP.store.dispatch(setAudioMuted(true));
    }

    if (!startWithVideoMuted && !startAudioOnly) {
        initialDevices.push(MEDIA_TYPE.VIDEO);
        requestedVideo = true;
    }

    let tryCreateLocalTracks = Promise.resolve([]);
    const { dispatch } = APP.store;

    if (requestedAudio || requestedVideo) {
        dispatch(resetPrejoinDeviceConfiguration());
        dispatch(gumPending(initialDevices, IGUMPendingState.PENDING_UNMUTE));
        tryCreateLocalTracks = createInitialLocalTracksF({
            requestedAudio,
            requestedVideo,
            firePermissionPromptIsShownEvent: true,
            timeout,
            skipEffects: true
        }, APP.store, errors)
        .finally(() => {
            dispatch(gumPending(initialDevices, IGUMPendingState.NONE));
        });
    }

    return {
        tryCreateLocalTracks,
        errors
    };
}

/**
 * Determines whether toggle camera should be enabled or not.
 *
 * @param {Function|Object} stateful - The redux store or {@code getState} function.
 * @returns {boolean} - Whether toggle camera should be enabled.
 */
export function isToggleCameraEnabled(stateful) {
    const state = toState(stateful);
    const { videoInput } = state['features/base/devices'].availableDevices;

    return isMobileBrowser() && Number(videoInput?.length) > 1;
}
