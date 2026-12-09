/* global interfaceConfig */

const MESSAGES = {
    en: {
        ended: 'The meeting has ended',
        thanks: 'Thank you for using {app}',
        hints: [
            'You can pin participants by clicking on their thumbnails.',
            'You can tell others you have something to say by using the "Raise Hand" feature',
            'You can learn about key shortcuts by pressing Shift+?',
            'You can learn more about the state of everyone\'s connection by hovering on the bars in their thumbnail',
            'You can hide all thumbnails by using the button in the bottom right corner'
        ]
    },
    ko: {
        ended: '종료되었습니다',
        thanks: '{app}을(를) 이용해 주셔서 감사합니다',
        hints: [
            '썸네일을 클릭하면 참가자를 고정할 수 있습니다.',
            '"손들기"로 발언하고 싶다는 것을 알릴 수 있습니다.',
            'Shift+? 를 누르면 단축키를 볼 수 있습니다.',
            '썸네일의 막대에 마우스를 올리면 연결 상태를 볼 수 있습니다.',
            '오른쪽 아래 버튼으로 모든 썸네일을 숨길 수 있습니다.'
        ]
    }
};

/**
 * Meeting UI language. i18next stores it in localStorage under "language".
 *
 * @return {string}
 */
function currentLanguage() {
    let lang = '';

    try {
        const params = new URLSearchParams(window.location.search);

        lang = params.get('lang')
            || window.sessionStorage.getItem('language')
            || window.localStorage.getItem('language')
            || (navigator.languages && navigator.languages[0])
            || navigator.language
            || '';
    } catch (e) {
        lang = '';
    }

    lang = String(lang).trim().replace(/^["']|["']$/g, '').toLowerCase().replace('_', '-');
    if (lang.indexOf('ko') === 0) {
        return 'ko';
    }

    return 'en';
}

/**
 * @param {string} id
 * @param {string} msg
 */
function insertTextMsg(id, msg) {
    const el = document.getElementById(id);

    if (el) {
        el.innerHTML = msg;
    }
}

/**
 * Sets the hint and thanks messages. Will be executed on load event.
 */
const HOST_ENDED = {
    en: 'Conference terminated by host',
    ko: '호스트가 회의를 종료했습니다'
};

function onLoad() {
    const language = currentLanguage();
    const pack = MESSAGES[language] || MESSAGES.en;
    const appName = (interfaceConfig && interfaceConfig.APP_NAME) || '';
    const nodes = document.querySelectorAll('[data-close-message]');

    document.documentElement.lang = language;

    for (let i = 0; i < nodes.length; i++) {
        const kind = nodes[i].getAttribute('data-close-message');
        let text = pack[kind] || pack.ended;
        const customThanks = interfaceConfig && interfaceConfig.THANK_YOU_MESSAGE;

        if (kind === 'thanks' && customThanks) {
            if (language === 'en') {
                text = customThanks;
            } else if (customThanks === HOST_ENDED.en && HOST_ENDED[language]) {
                text = HOST_ENDED[language];
            }
        }
        nodes[i].textContent = text.replace('{app}', appName);
    }

    const savedNotification = window.localStorage.getItem('saved_notification');

    if (savedNotification) {
        window.localStorage.removeItem('saved_notification');
    }

    if (interfaceConfig && interfaceConfig.CLOSE_PAGE_GUEST_HINT) {
        const element = document.getElementById('hintQuestion');

        if (window.sessionStorage.getItem('guest') === 'true' && element) {
            element.classList.add('hide');
            insertTextMsg('hintMessage', interfaceConfig.CLOSE_PAGE_GUEST_HINT);

            return;
        }
    }

    const hints = pack.hints || [];
    const hint = hints.length ? hints[Math.round(Math.random() * (hints.length - 1))] : '';

    insertTextMsg('hintMessage', hint);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onLoad);
} else {
    onLoad();
}
