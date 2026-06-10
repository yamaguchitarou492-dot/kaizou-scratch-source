const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const formatMessage = require('format-message');

// eslint-disable-next-line max-len
const blockIconURI = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgdmlld0JveD0iMCAwIDQwIDQwIj48cGF0aCBkPSJNNiA1aDI4bC0yLjUgMjhMMjAgMzZMOC41IDMzeiIgZmlsbD0iI0U0NEYyNiIvPjxwYXRoIGQ9Ik0yMCAzMy43VjcuOWgxMC44TDI4LjcgMzEuMnoiIGZpbGw9IiNGMTY1MjkiLz48cGF0aCBkPSJNMTIuNCAxMy42aDcuNnYzSDE1LjdsLjMgMy4yaDR2M2gtNi43em0yLjQgOC42aDMuMWwuMiAyLjUgMS45LjUgMS45LS41LjItMi42aDMuMWwtLjQgNC44LTQuOCAxLjMtNC44LTEuM3oiIGZpbGw9IiNmZmYiLz48L3N2Zz4=';

// eslint-disable-next-line max-len
const menuIconURI = blockIconURI;

const TRANSLATIONS = {
    en: {
        categoryName: 'HTML',
        clearHtml: 'clear HTML',
        setTitle: 'set page title to [TITLE]',
        addText: 'add text [TEXT]',
        addParagraph: 'add paragraph [TEXT]',
        addHeading: 'add heading level [LEVEL] with text [TEXT]',
        addImage: 'add image url [URL] alt [ALT]',
        addLink: 'add link [TEXT] url [URL]',
        addLineBreak: 'add line break',
        addList: 'add [TYPE] list with items [ITEMS]',
        addDiv: 'add div with content [CONTENT]',
        addButton: 'add button [LABEL]',
        startTag: 'start tag [TAG]',
        endTag: 'end tag [TAG]',
        addRaw: 'add raw HTML [HTML]',
        getHtml: 'current HTML',
        listOrdered: 'numbered',
        listUnordered: 'bulleted',
        defaultTitle: 'My Page',
        defaultText: 'Hello!',
        defaultImg: 'https://placehold.co/200',
        defaultAlt: 'image',
        defaultLink: 'Click here',
        defaultUrl: 'https://example.com',
        defaultItems: 'apple, banana, cherry',
        defaultContent: 'content',
        defaultButton: 'OK',
        defaultTag: 'section'
    },
    ja: {
        categoryName: 'HTML',
        clearHtml: 'HTMLをぜんぶけす',
        setTitle: 'ページのタイトルを [TITLE] にする',
        addText: 'テキスト [TEXT] をついか',
        addParagraph: 'だんらく [TEXT] をついか',
        addHeading: 'みだし レベル [LEVEL] テキスト [TEXT] をついか',
        addImage: 'がぞう URL [URL] 代替テキスト [ALT] をついか',
        addLink: 'リンク [TEXT] URL [URL] をついか',
        addLineBreak: 'かいぎょうをついか',
        addList: '[TYPE] リスト こうもく [ITEMS] をついか',
        addDiv: 'div を なかみ [CONTENT] でついか',
        addButton: 'ボタン [LABEL] をついか',
        startTag: 'タグ [TAG] をひらく',
        endTag: 'タグ [TAG] をとじる',
        addRaw: 'なまHTML [HTML] をついか',
        getHtml: 'いまのHTML',
        listOrdered: 'ばんごうつき',
        listUnordered: 'てんつき',
        defaultTitle: 'マイページ',
        defaultText: 'こんにちは！',
        defaultImg: 'https://placehold.co/200',
        defaultAlt: 'がぞう',
        defaultLink: 'ここをクリック',
        defaultUrl: 'https://example.com',
        defaultItems: 'りんご, バナナ, さくらんぼ',
        defaultContent: 'なかみ',
        defaultButton: 'OK',
        defaultTag: 'section'
    },
    zh: {
        categoryName: 'HTML',
        clearHtml: '清除 HTML',
        setTitle: '设置页面标题为 [TITLE]',
        addText: '添加文字 [TEXT]',
        addParagraph: '添加段落 [TEXT]',
        addHeading: '添加标题 等级 [LEVEL] 文字 [TEXT]',
        addImage: '添加图片 链接 [URL] 替代文字 [ALT]',
        addLink: '添加链接 [TEXT] 网址 [URL]',
        addLineBreak: '添加换行',
        addList: '添加 [TYPE] 列表 项目 [ITEMS]',
        addDiv: '添加 div 内容 [CONTENT]',
        addButton: '添加按钮 [LABEL]',
        startTag: '开始标签 [TAG]',
        endTag: '结束标签 [TAG]',
        addRaw: '添加原始 HTML [HTML]',
        getHtml: '当前 HTML',
        listOrdered: '编号',
        listUnordered: '项目符号',
        defaultTitle: '我的页面',
        defaultText: '你好！',
        defaultImg: 'https://placehold.co/200',
        defaultAlt: '图片',
        defaultLink: '点击这里',
        defaultUrl: 'https://example.com',
        defaultItems: '苹果, 香蕉, 樱桃',
        defaultContent: '内容',
        defaultButton: '确定',
        defaultTag: 'section'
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

const escapeHtml = str => String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

class Scratch3HtmlBlocks {
    constructor (runtime) {
        this.runtime = runtime;
        if (!this.runtime.kaizou) this.runtime.kaizou = {};
        if (typeof this.runtime.kaizou.htmlTitle !== 'string') this.runtime.kaizou.htmlTitle = 'My Page';
        if (typeof this.runtime.kaizou.htmlBody !== 'string') this.runtime.kaizou.htmlBody = '';
        // Notify the GUI that the HTML extension is loaded so it can show the tab.
        // IMPORTANT: defer to a microtask so this does NOT fire synchronously during
        // extension registration. Emitting synchronously here triggers a React re-render
        // (tab badge becomes visible) mid-registration, which shifts the editor layout
        // while Blockly is about to reflow the flyout — causing every block in the open
        // core category to stack at y=0. Deferring breaks that two-tick race.
        if (this.runtime.emit) {
            Promise.resolve().then(() => this.runtime.emit('KAIZOU_HTML_LOADED'));
        }
    }

    _emitChanged () {
        if (this.runtime.emit) this.runtime.emit('KAIZOU_HTML_CHANGED');
    }

    _append (htmlFragment) {
        this.runtime.kaizou.htmlBody += htmlFragment;
        this._emitChanged();
    }

    getInfo () {
        return {
            id: 'html',
            name: tr('categoryName'),
            color1: '#E44F26',
            color2: '#C7421E',
            color3: '#A53517',
            blockIconURI,
            menuIconURI,
            blocks: [
                {
                    opcode: 'clearHtml',
                    blockType: BlockType.COMMAND,
                    text: tr('clearHtml')
                },
                {
                    opcode: 'setTitle',
                    blockType: BlockType.COMMAND,
                    text: tr('setTitle'),
                    arguments: {
                        TITLE: {type: ArgumentType.STRING, defaultValue: tr('defaultTitle')}
                    }
                },
                '---',
                {
                    opcode: 'addParagraph',
                    blockType: BlockType.COMMAND,
                    text: tr('addParagraph'),
                    arguments: {
                        TEXT: {type: ArgumentType.STRING, defaultValue: tr('defaultText')}
                    }
                },
                {
                    opcode: 'addHeading',
                    blockType: BlockType.COMMAND,
                    text: tr('addHeading'),
                    arguments: {
                        LEVEL: {type: ArgumentType.NUMBER, menu: 'levels', defaultValue: '1'},
                        TEXT: {type: ArgumentType.STRING, defaultValue: tr('defaultText')}
                    }
                },
                {
                    opcode: 'addText',
                    blockType: BlockType.COMMAND,
                    text: tr('addText'),
                    arguments: {
                        TEXT: {type: ArgumentType.STRING, defaultValue: tr('defaultText')}
                    }
                },
                {
                    opcode: 'addLineBreak',
                    blockType: BlockType.COMMAND,
                    text: tr('addLineBreak')
                },
                '---',
                {
                    opcode: 'addImage',
                    blockType: BlockType.COMMAND,
                    text: tr('addImage'),
                    arguments: {
                        URL: {type: ArgumentType.STRING, defaultValue: tr('defaultImg')},
                        ALT: {type: ArgumentType.STRING, defaultValue: tr('defaultAlt')}
                    }
                },
                {
                    opcode: 'addLink',
                    blockType: BlockType.COMMAND,
                    text: tr('addLink'),
                    arguments: {
                        TEXT: {type: ArgumentType.STRING, defaultValue: tr('defaultLink')},
                        URL: {type: ArgumentType.STRING, defaultValue: tr('defaultUrl')}
                    }
                },
                {
                    opcode: 'addList',
                    blockType: BlockType.COMMAND,
                    text: tr('addList'),
                    arguments: {
                        TYPE: {type: ArgumentType.STRING, menu: 'listTypes', defaultValue: 'ul'},
                        ITEMS: {type: ArgumentType.STRING, defaultValue: tr('defaultItems')}
                    }
                },
                {
                    opcode: 'addDiv',
                    blockType: BlockType.COMMAND,
                    text: tr('addDiv'),
                    arguments: {
                        CONTENT: {type: ArgumentType.STRING, defaultValue: tr('defaultContent')}
                    }
                },
                {
                    opcode: 'addButton',
                    blockType: BlockType.COMMAND,
                    text: tr('addButton'),
                    arguments: {
                        LABEL: {type: ArgumentType.STRING, defaultValue: tr('defaultButton')}
                    }
                },
                '---',
                {
                    opcode: 'startTag',
                    blockType: BlockType.COMMAND,
                    text: tr('startTag'),
                    arguments: {
                        TAG: {type: ArgumentType.STRING, defaultValue: tr('defaultTag')}
                    }
                },
                {
                    opcode: 'endTag',
                    blockType: BlockType.COMMAND,
                    text: tr('endTag'),
                    arguments: {
                        TAG: {type: ArgumentType.STRING, defaultValue: tr('defaultTag')}
                    }
                },
                {
                    opcode: 'addRaw',
                    blockType: BlockType.COMMAND,
                    text: tr('addRaw'),
                    arguments: {
                        HTML: {type: ArgumentType.STRING, defaultValue: '<hr>'}
                    }
                },
                '---',
                {
                    opcode: 'getHtml',
                    blockType: BlockType.REPORTER,
                    text: tr('getHtml')
                }
            ],
            menus: {
                levels: {
                    acceptReporters: true,
                    items: ['1', '2', '3', '4', '5', '6']
                },
                listTypes: {
                    acceptReporters: true,
                    items: [
                        {text: tr('listUnordered'), value: 'ul'},
                        {text: tr('listOrdered'), value: 'ol'}
                    ]
                }
            }
        };
    }

    clearHtml () {
        this.runtime.kaizou.htmlBody = '';
        this.runtime.kaizou.htmlTitle = 'My Page';
        this._emitChanged();
    }

    setTitle (args) {
        this.runtime.kaizou.htmlTitle = Cast.toString(args.TITLE);
        this._emitChanged();
    }

    addText (args) {
        this._append(escapeHtml(Cast.toString(args.TEXT)));
    }

    addParagraph (args) {
        this._append(`<p>${escapeHtml(Cast.toString(args.TEXT))}</p>\n`);
    }

    addHeading (args) {
        let level = parseInt(Cast.toString(args.LEVEL), 10);
        if (isNaN(level) || level < 1) level = 1;
        if (level > 6) level = 6;
        this._append(`<h${level}>${escapeHtml(Cast.toString(args.TEXT))}</h${level}>\n`);
    }

    addLineBreak () {
        this._append('<br>\n');
    }

    addImage (args) {
        const url = escapeHtml(Cast.toString(args.URL));
        const alt = escapeHtml(Cast.toString(args.ALT));
        this._append(`<img src="${url}" alt="${alt}">\n`);
    }

    addLink (args) {
        const text = escapeHtml(Cast.toString(args.TEXT));
        const url = escapeHtml(Cast.toString(args.URL));
        this._append(`<a href="${url}">${text}</a>\n`);
    }

    addList (args) {
        const type = Cast.toString(args.TYPE) === 'ol' ? 'ol' : 'ul';
        const items = Cast.toString(args.ITEMS).split(',').map(s => s.trim()).filter(Boolean);
        const itemHtml = items.map(it => `  <li>${escapeHtml(it)}</li>`).join('\n');
        this._append(`<${type}>\n${itemHtml}\n</${type}>\n`);
    }

    addDiv (args) {
        this._append(`<div>${escapeHtml(Cast.toString(args.CONTENT))}</div>\n`);
    }

    addButton (args) {
        this._append(`<button>${escapeHtml(Cast.toString(args.LABEL))}</button>\n`);
    }

    startTag (args) {
        const tag = String(args.TAG || '').replace(/[^a-zA-Z0-9-]/g, '');
        if (!tag) return;
        this._append(`<${tag}>\n`);
    }

    endTag (args) {
        const tag = String(args.TAG || '').replace(/[^a-zA-Z0-9-]/g, '');
        if (!tag) return;
        this._append(`</${tag}>\n`);
    }

    addRaw (args) {
        this._append(`${Cast.toString(args.HTML)}\n`);
    }

    getHtml () {
        return this.runtime.kaizou.htmlBody || '';
    }
}

module.exports = Scratch3HtmlBlocks;
