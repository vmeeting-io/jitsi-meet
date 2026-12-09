import React, { useEffect, useState } from 'react';

export const NotificationsTransitionContext = React.createContext({
    unmounting: new Map()
});

const NotificationsTransition = ({ children }) => {
    const [ childrenToRender, setChildrenToRender ] = useState(children);
    const [ timeoutIds, setTimeoutIds ] = useState(new Map());

    useEffect(() => {
        const toUnmount = childrenToRender.filter(child =>
            children.findIndex(c => c.props.uid === child.props.uid) === -1) ?? [];
        const toMount = children?.filter(child =>
            childrenToRender.findIndex(c => c.props.uid === child.props.uid) === -1) ?? [];

        /**
         * Update current notifications.
         * In some cases the UID is the same but the other props change.
         * This way we make sure the notification displays the latest info.
         */
        children.forEach(child => {
            const index = childrenToRender.findIndex(c => c.props.uid === child.props.uid);

            if (index !== -1) {
                childrenToRender[index] = child;
            }
        });

        if (toUnmount.length > 0) {
            const ids = new Map(timeoutIds);

            toUnmount.forEach(child => {
                const uid = child.props.uid;
                const timeoutId = setTimeout(() => {
                    setTimeoutIds(prev => {
                        if (!prev.has(uid)) {
                            return prev;
                        }
                        const next = new Map(prev);

                        next.set(uid, null);

                        return next;
                    });
                }, 250);

                ids.set(child.props.uid, timeoutId);
            });
            setTimeoutIds(ids);
        }

        setChildrenToRender(toMount.concat(childrenToRender));
    }, [ children ]);

    useEffect(() => {
        const toRemove = [];

        timeoutIds.forEach((value, key) => {
            if (value === null) {
                toRemove.push(key);
                timeoutIds.delete(key);
            }
        });

        toRemove.length > 0 && setChildrenToRender(childrenToRender.filter(child =>
            toRemove.findIndex(id => child.props.uid === id) === -1));
    }, [ timeoutIds ]);

    return (
        <NotificationsTransitionContext.Provider value = {{ unmounting: timeoutIds }}>
            {childrenToRender}
        </NotificationsTransitionContext.Provider>
    );
};

export default NotificationsTransition;
