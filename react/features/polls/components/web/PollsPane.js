import React from 'react';
import { makeStyles } from 'tss-react/mui';

import Button from '../../../base/ui/components/web/Button';
import AbstractPollsPane, { AbstractProps } from '../AbstractPollsPane';

import PollCreate from './PollCreate';
import PollsList from './PollsList';
/* eslint-enable lines-around-comment */

const useStyles = makeStyles()(() => {
    return {
        container: {
            display: 'flex',
            flex: '1 1 auto',
            flexDirection: 'column',
            minHeight: 0
        },
        listContainer: {
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto'
        },
        footer: {
            boxSizing: 'border-box',
            flexShrink: 0,
            padding: '16px 24px',
            paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))'
        }
    };
});

const PollsPane = ({ createMode, isModerationEnabled, onCreate, setCreateMode, t }) => {
    const { classes } = useStyles();

    return createMode
        ? <PollCreate setCreateMode = { setCreateMode } />
        : <div className = { classes.container }>
            <div className = { classes.listContainer } >
                <PollsList canCreate = { !isModerationEnabled } />
            </div>
            { !isModerationEnabled && (
                <div className = { classes.footer }>
                    <Button
                        accessibilityLabel = { t('polls.create.create') }
                        fullWidth = { true }
                        labelKey = { 'polls.create.create' }
                        onClick = { onCreate } />
                </div>
            )}
        </div>;
};

/*
 * We apply AbstractPollsPane to fill in the AbstractProps common
 * to both the web and native implementations.
 */
// eslint-disable-next-line new-cap
export default AbstractPollsPane(PollsPane);
