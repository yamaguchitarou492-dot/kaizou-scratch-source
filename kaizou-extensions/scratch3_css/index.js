const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const formatMessage = require('format-message');

// eslint-disable-next-line max-len
const blockIconURI = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgdmlld0JveD0iMCAwIDQwIDQwIj48cGF0aCBkPSJNNiA1aDI4bC0yLjUgMjhMMjAgMzZMOC41IDMzeiIgZmlsbD0iIzE1NzJCNiIvPjxwYXRoIGQ9Ik0yMCAzMy43VjcuOWgxMC44TDI4LjcgMzEuMnoiIGZpbGw9IiMzMzlBRjAiLz48cGF0aCBkPSJNMTUuNyAxOC4ybC4zIDMuMmgxMmwtLjQgNC44LTQuOCAxLjMtNC44LTEuM2wtLjItMi41aDMuMWwuMSAxLjMgMS44LjQgMS44LS40LjItMi40SDE1LjJsLS44LTguMmgxNS40bC0uMyAzeiIgZmlsbD0iI2ZmZiIvPjwvc3ZnPg==';

// eslint-disable-next-line max-len
const menuIconURI = blockIconURI;

const TRANSLATIONS = {
    en: {
        categoryName: 'CSS',
        clearCss: 'clear CSS',
        setProperty: 'set [SELECTOR] property [PROP] to [VALUE]',
        setColor: 'set text color of [SELECTOR] to [COLOR]',
        setBackground: 'set background of [SELECTOR] to [COLOR]',
        setFontSize: 'set font size of [SELECTOR] to [SIZE] px',
        setFontFamily: 'set font of [SELECTOR] to [FONT]',
        setPadding: 'set padding of [SELECTOR] to [SIZE] px',
        setMargin: 'set margin of [SELECTOR] to [SIZE] px',
        setBorder: 'add border to [SELECTOR] width [W] px color [COLOR]',
        setAlign: 'set text align of [SELECTOR] to [ALIGN]',
        addRaw: 'add raw CSS [CSS]',
        getCss: 'current CSS',
        alignLeft: 'left',
        alignCenter: 'center',
        alignRight: 'right',
        defaultSelector: 'body',
        defaultProp: 'color',
        defaultValue: 'red',
        defaultFont: 'sans-serif',
        defaultCss: 'h1 { color: blue; }'
    },
    ja: {
        categoryName: 'CSS',
        clearCss: 'CSSをぜんぶけす',
        setProperty: '[SELECTOR] の [PROP] を [VALUE] にする',
        setColor: '[SELECTOR] の もじいろ を [COLOR] にする',
        setBackground: '[SELECTOR] の はいけいいろ を [COLOR] にする',
        setFontSize: '[SELECTOR] の もじのおおきさ を [SIZE] px にする',
        setFontFamily: '[SELECTOR] の フォント を [FONT] にする',
        setPadding: '[SELECTOR] の パディング を [SIZE] px にする',
        setMargin: '[SELECTOR] の マージン を [SIZE] px にする',
        setBorder: '[SELECTOR] に わくせん ふとさ [W] px いろ [COLOR] をつける',
        setAlign: '[SELECTOR] の もじよせ を [ALIGN] にする',
        addRaw: 'なまCSS [CSS] をついか',
        getCss: 'いまのCSS',
        alignLeft: 'ひだり',
        alignCenter: 'まんなか',
        alignRight: 'みぎ',
        defaultSelector: 'body',
        defaultProp: 'color',
        defaultValue: 'red',
        defaultFont: 'sans-serif',
        defaultCss: 'h1 { color: blue; }'
    },
    zh: {
        categoryName: 'CSS',
        clearCss: '清除 CSS',
        setProperty: '设置 [SELECTOR] 属性 [PROP] 为 [VALUE]',
        setColor: '设置 [SELECTOR] 的文字颜色为 [COLOR]',
        setBackground: '设置 [SELECTOR] 的背景为 [COLOR]',
        setFontSize: '设置 [SELECTOR] 的字号为 [SIZE] px',
        setFontFamily: '设置 [SELECTOR] 的字体为 [FONT]',
        setPadding: '设置 [SELECTOR] 的内边距为 [SIZE] px',
        setMargin: '设置 [SELECTOR] 的外边距为 [SIZE] px',
        setBorder: '为 [SELECTOR] 添加边框 宽度 [W] px 颜色 [COLOR]',
        setAlign: '设置 [SELECTOR] 的文本对齐为 [ALIGN]',
        addRaw: '添加原始 CSS [CSS]',
        getCss: '当前 CSS',
        alignLeft: '左',
        alignCenter: '居中',
        alignRight: '右',
        defaultSelector: 'body',
        defaultProp: 'color',
        defaultValue: 'red',
        defaultFont: 'sans-serif',
        defaultCss: 'h1 { color: blue; }'
    }
};

const tr = key => {
    let locale = 'en';
    try {
        locale = (formatMessage.setup().locale || 'en').toLowerCase();
    } catch (e) { /* ignore */ }
    const lang = locale.split('-')[0];
    return (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) || TRANSLATIONS.en[key] || key;
};

const sanitizeSelector = sel => String(sel || '').replace(/[{}\n\r]/g, '').trim() || 'body';
const sanitizeValue = v => String(v || '').replace(/[;{}\n\r]/g, '').trim();

class Scratch3CssBlocks {
    constructor (runtime) {
        this.runtime = runtime;
        if (!this.runtime.kaizou) this.runtime.kaizou = {};
        if (typeof this.runtime.kaizou.cssBody !== 'string') this.runtime.kaizou.cssBody = '';
        // Defer to a microtask — see scratch3_html for why a synchronous emit corrupts
        // the flyout layout (two-tick re-render race).
        if (this.runtime.emit) {
            Promise.resolve().then(() => this.runtime.emit('KAIZOU_CSS_LOADED'));
        }
    }

    _emitChanged () {
        if (this.runtime.emit) this.runtime.emit('KAIZOU_CSS_CHANGED');
    }

    _append (rule) {
        this.runtime.kaizou.cssBody += rule;
        this._emitChanged();
    }

    getInfo () {
        return {
            id: 'css',
            name: tr('categoryName'),
            color1: '#1572B6',
            color2: '#0F5A93',
            color3: '#0B4675',
            blockIconURI,
            menuIconURI,
            blocks: [
                {
                    opcode: 'clearCss',
                    blockType: BlockType.COMMAND,
                    text: tr('clearCss')
                },
                '---',
                {
                    opcode: 'setProperty',
                    blockType: BlockType.COMMAND,
                    text: tr('setProperty'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        PROP: {type: ArgumentType.STRING, defaultValue: tr('defaultProp')},
                        VALUE: {type: ArgumentType.STRING, defaultValue: tr('defaultValue')}
                    }
                },
                {
                    opcode: 'setColor',
                    blockType: BlockType.COMMAND,
                    text: tr('setColor'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        COLOR: {type: ArgumentType.COLOR, defaultValue: '#ff0000'}
                    }
                },
                {
                    opcode: 'setBackground',
                    blockType: BlockType.COMMAND,
                    text: tr('setBackground'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        COLOR: {type: ArgumentType.COLOR, defaultValue: '#ffff99'}
                    }
                },
                {
                    opcode: 'setFontSize',
                    blockType: BlockType.COMMAND,
                    text: tr('setFontSize'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: 'p'},
                        SIZE: {type: ArgumentType.NUMBER, defaultValue: 16}
                    }
                },
                {
                    opcode: 'setFontFamily',
                    blockType: BlockType.COMMAND,
                    text: tr('setFontFamily'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        FONT: {type: ArgumentType.STRING, defaultValue: tr('defaultFont')}
                    }
                },
                {
                    opcode: 'setPadding',
                    blockType: BlockType.COMMAND,
                    text: tr('setPadding'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        SIZE: {type: ArgumentType.NUMBER, defaultValue: 10}
                    }
                },
                {
                    opcode: 'setMargin',
                    blockType: BlockType.COMMAND,
                    text: tr('setMargin'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        SIZE: {type: ArgumentType.NUMBER, defaultValue: 10}
                    }
                },
                {
                    opcode: 'setBorder',
                    blockType: BlockType.COMMAND,
                    text: tr('setBorder'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: 'div'},
                        W: {type: ArgumentType.NUMBER, defaultValue: 2},
                        COLOR: {type: ArgumentType.COLOR, defaultValue: '#000000'}
                    }
                },
                {
                    opcode: 'setAlign',
                    blockType: BlockType.COMMAND,
                    text: tr('setAlign'),
                    arguments: {
                        SELECTOR: {type: ArgumentType.STRING, defaultValue: tr('defaultSelector')},
                        ALIGN: {type: ArgumentType.STRING, menu: 'aligns', defaultValue: 'center'}
                    }
                },
                '---',
                {
                    opcode: 'addRaw',
                    blockType: BlockType.COMMAND,
                    text: tr('addRaw'),
                    arguments: {
                        CSS: {type: ArgumentType.STRING, defaultValue: tr('defaultCss')}
                    }
                },
                {
                    opcode: 'getCss',
                    blockType: BlockType.REPORTER,
                    text: tr('getCss')
                }
            ],
            menus: {
                aligns: {
                    acceptReporters: true,
                    items: [
                        {text: tr('alignLeft'), value: 'left'},
                        {text: tr('alignCenter'), value: 'center'},
                        {text: tr('alignRight'), value: 'right'}
                    ]
                }
            }
        };
    }

    clearCss () {
        this.runtime.kaizou.cssBody = '';
        this._emitChanged();
    }

    setProperty (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const prop = sanitizeValue(args.PROP);
        const val = sanitizeValue(args.VALUE);
        if (!prop) return;
        this._append(`${sel} { ${prop}: ${val}; }\n`);
    }

    setColor (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const color = sanitizeValue(args.COLOR);
        this._append(`${sel} { color: ${color}; }\n`);
    }

    setBackground (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const color = sanitizeValue(args.COLOR);
        this._append(`${sel} { background-color: ${color}; }\n`);
    }

    setFontSize (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const size = Cast.toNumber(args.SIZE);
        this._append(`${sel} { font-size: ${size}px; }\n`);
    }

    setFontFamily (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const font = sanitizeValue(args.FONT);
        this._append(`${sel} { font-family: ${font}; }\n`);
    }

    setPadding (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const size = Cast.toNumber(args.SIZE);
        this._append(`${sel} { padding: ${size}px; }\n`);
    }

    setMargin (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const size = Cast.toNumber(args.SIZE);
        this._append(`${sel} { margin: ${size}px; }\n`);
    }

    setBorder (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const w = Cast.toNumber(args.W);
        const color = sanitizeValue(args.COLOR);
        this._append(`${sel} { border: ${w}px solid ${color}; }\n`);
    }

    setAlign (args) {
        const sel = sanitizeSelector(args.SELECTOR);
        const align = sanitizeValue(args.ALIGN);
        this._append(`${sel} { text-align: ${align}; }\n`);
    }

    addRaw (args) {
        this._append(`${Cast.toString(args.CSS)}\n`);
    }

    getCss () {
        return this.runtime.kaizou.cssBody || '';
    }
}

module.exports = Scratch3CssBlocks;
