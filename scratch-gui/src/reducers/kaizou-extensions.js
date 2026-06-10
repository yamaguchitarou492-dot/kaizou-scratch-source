const SET_HTML_LOADED = 'kaizou/SET_HTML_LOADED';
const SET_CSS_LOADED = 'kaizou/SET_CSS_LOADED';
const SET_HTML_CONTENT = 'kaizou/SET_HTML_CONTENT';
const SET_CSS_CONTENT = 'kaizou/SET_CSS_CONTENT';
const SET_HTML_TITLE = 'kaizou/SET_HTML_TITLE';

const initialState = {
    htmlLoaded: false,
    cssLoaded: false,
    htmlContent: '',
    cssContent: '',
    htmlTitle: 'My Page'
};

const reducer = function (state, action) {
    if (typeof state === 'undefined') state = initialState;
    switch (action.type) {
    case SET_HTML_LOADED:
        return Object.assign({}, state, {htmlLoaded: !!action.loaded});
    case SET_CSS_LOADED:
        return Object.assign({}, state, {cssLoaded: !!action.loaded});
    case SET_HTML_CONTENT:
        return Object.assign({}, state, {htmlContent: action.content});
    case SET_CSS_CONTENT:
        return Object.assign({}, state, {cssContent: action.content});
    case SET_HTML_TITLE:
        return Object.assign({}, state, {htmlTitle: action.title});
    default:
        return state;
    }
};

const setHtmlLoaded = loaded => ({type: SET_HTML_LOADED, loaded});
const setCssLoaded = loaded => ({type: SET_CSS_LOADED, loaded});
const setHtmlContent = content => ({type: SET_HTML_CONTENT, content});
const setCssContent = content => ({type: SET_CSS_CONTENT, content});
const setHtmlTitle = title => ({type: SET_HTML_TITLE, title});

export {
    reducer as default,
    initialState as kaizouExtensionsInitialState,
    setHtmlLoaded,
    setCssLoaded,
    setHtmlContent,
    setCssContent,
    setHtmlTitle
};
