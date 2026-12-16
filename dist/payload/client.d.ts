import React from 'react';

type PostaPanelProps = {
    /** Extra class on the root element. */
    className?: string;
    /** false drops the built-in stylesheet. */
    styles?: boolean;
};
declare function PostaPanel({ className, styles }?: PostaPanelProps): React.JSX.Element | null;

export { PostaPanel, type PostaPanelProps, PostaPanel as default };
