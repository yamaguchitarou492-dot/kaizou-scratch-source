import React from 'react';
import PropTypes from 'prop-types';
import {connect} from 'react-redux';

import styles from './css-tab.css';
import {setCssContent} from '../../reducers/kaizou-extensions';

const STRINGS = {
    en: {
        code: 'CSS source',
        preview: 'Live preview',
        download: 'Download CSS',
        clear: 'Clear',
        empty: 'Use CSS blocks in the Code tab to add styles.'
    },
    ja: {
        code: 'CSSソース',
        preview: 'プレビュー',
        download: 'CSSをダウンロード',
        clear: 'クリア',
        empty: 'コードタブの CSS ブロックでスタイルを追加しよう。'
    },
    zh: {
        code: 'CSS 源代码',
        preview: '实时预览',
        download: '下载 CSS',
        clear: '清除',
        empty: '在代码标签中使用 CSS 块来添加样式。'
    }
};

const pickLang = locale => {
    if (!locale) return 'en';
    const l = locale.toLowerCase().split('-')[0];
    return STRINGS[l] ? l : 'en';
};

const buildPreviewHtml = (htmlBody, css) => {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${css || ''}</style></head><body>${htmlBody || '<p>Hello</p><h1>Heading</h1><div>Box</div><button>Button</button>'}</body></html>`;
};

class CssTab extends React.Component {
    constructor (props) {
        super(props);
        this.handleDownload = this.handleDownload.bind(this);
        this.handleClear = this.handleClear.bind(this);
        this.refreshFromRuntime = this.refreshFromRuntime.bind(this);
    }

    componentDidMount () {
        this.refreshFromRuntime();
    }

    componentDidUpdate (prevProps) {
        if (prevProps.isVisible !== this.props.isVisible && this.props.isVisible) {
            this.refreshFromRuntime();
        }
    }

    refreshFromRuntime () {
        const rt = this.props.vm && this.props.vm.runtime;
        if (!rt || !rt.kaizou) return;
        if (rt.kaizou.cssBody !== this.props.cssContent) {
            this.props.dispatchSetCssContent(rt.kaizou.cssBody || '');
        }
    }

    handleDownload () {
        const blob = new Blob([this.props.cssContent || ''], {type: 'text/css;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'style.css';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    handleClear () {
        if (this.props.vm && this.props.vm.runtime && this.props.vm.runtime.kaizou) {
            this.props.vm.runtime.kaizou.cssBody = '';
            this.props.vm.runtime.emit('KAIZOU_CSS_CHANGED');
        }
        this.props.dispatchSetCssContent('');
    }

    render () {
        const lang = pickLang(this.props.locale);
        const s = STRINGS[lang];
        const preview = buildPreviewHtml(this.props.htmlContent, this.props.cssContent);
        return (
            <div className={styles.wrapper}>
                <div className={styles.toolbar}>
                    <button
                        className={styles.button}
                        onClick={this.handleDownload}
                    >{s.download}</button>
                    <button
                        className={`${styles.button} ${styles.buttonSecondary}`}
                        onClick={this.handleClear}
                    >{s.clear}</button>
                </div>
                <div className={styles.content}>
                    <div className={styles.codePane}>
                        <div className={styles.paneTitle}>{s.code}</div>
                        {this.props.cssContent ?
                            <textarea
                                className={styles.codeArea}
                                value={this.props.cssContent}
                                readOnly
                            /> :
                            <div className={`${styles.codeArea} ${styles.empty}`}>{s.empty}</div>
                        }
                    </div>
                    <div className={styles.previewPane}>
                        <div className={styles.paneTitle}>{s.preview}</div>
                        <iframe
                            className={styles.previewFrame}
                            title="CSS preview"
                            sandbox="allow-same-origin"
                            srcDoc={preview}
                        />
                    </div>
                </div>
            </div>
        );
    }
}

CssTab.propTypes = {
    vm: PropTypes.object.isRequired,
    isVisible: PropTypes.bool,
    locale: PropTypes.string,
    cssContent: PropTypes.string,
    htmlContent: PropTypes.string,
    dispatchSetCssContent: PropTypes.func.isRequired
};

const mapStateToProps = state => ({
    locale: state.locales.locale,
    cssContent: state.scratchGui.kaizouExtensions.cssContent,
    htmlContent: state.scratchGui.kaizouExtensions.htmlContent
});

const mapDispatchToProps = dispatch => ({
    dispatchSetCssContent: content => dispatch(setCssContent(content))
});

export default connect(mapStateToProps, mapDispatchToProps)(CssTab);
