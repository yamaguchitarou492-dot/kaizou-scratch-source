import React from 'react';
import PropTypes from 'prop-types';
import {connect} from 'react-redux';

import styles from './html-tab.css';
import {setHtmlContent, setHtmlTitle} from '../../reducers/kaizou-extensions';

const STRINGS = {
    en: {
        title: 'Page title',
        code: 'HTML source',
        preview: 'Preview',
        download: 'Download HTML',
        clear: 'Clear',
        empty: 'Use HTML blocks in the Code tab to build your page.'
    },
    ja: {
        title: 'ページタイトル',
        code: 'HTMLソース',
        preview: 'プレビュー',
        download: 'HTMLをダウンロード',
        clear: 'クリア',
        empty: 'コードタブの HTML ブロックを使ってページを組み立てよう。'
    },
    zh: {
        title: '页面标题',
        code: 'HTML 源代码',
        preview: '预览',
        download: '下载 HTML',
        clear: '清除',
        empty: '在代码标签中使用 HTML 块来构建你的页面。'
    }
};

const pickLang = locale => {
    if (!locale) return 'en';
    const l = locale.toLowerCase().split('-')[0];
    return STRINGS[l] ? l : 'en';
};

const buildFullHtml = (title, body, css) => {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${(title || 'My Page').replace(/[<>&"]/g, '')}</title>
<style>
${css || ''}
</style>
</head>
<body>
${body || ''}
</body>
</html>`;
};

class HtmlTab extends React.Component {
    constructor (props) {
        super(props);
        this.handleTitleChange = this.handleTitleChange.bind(this);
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
        if (rt.kaizou.htmlBody !== this.props.htmlContent) {
            this.props.dispatchSetHtmlContent(rt.kaizou.htmlBody || '');
        }
        if (rt.kaizou.htmlTitle !== this.props.htmlTitle) {
            this.props.dispatchSetHtmlTitle(rt.kaizou.htmlTitle || 'My Page');
        }
    }

    handleTitleChange (e) {
        const value = e.target.value;
        this.props.dispatchSetHtmlTitle(value);
        if (this.props.vm && this.props.vm.runtime && this.props.vm.runtime.kaizou) {
            this.props.vm.runtime.kaizou.htmlTitle = value;
        }
    }

    handleDownload () {
        const full = buildFullHtml(this.props.htmlTitle, this.props.htmlContent, this.props.cssContent);
        const blob = new Blob([full], {type: 'text/html;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(this.props.htmlTitle || 'page').replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    handleClear () {
        if (this.props.vm && this.props.vm.runtime && this.props.vm.runtime.kaizou) {
            this.props.vm.runtime.kaizou.htmlBody = '';
            this.props.vm.runtime.kaizou.htmlTitle = 'My Page';
            this.props.vm.runtime.emit('KAIZOU_HTML_CHANGED');
        }
        this.props.dispatchSetHtmlContent('');
        this.props.dispatchSetHtmlTitle('My Page');
    }

    render () {
        const lang = pickLang(this.props.locale);
        const s = STRINGS[lang];
        const preview = buildFullHtml(this.props.htmlTitle, this.props.htmlContent, this.props.cssContent);
        return (
            <div className={styles.wrapper}>
                <div className={styles.toolbar}>
                    <span className={styles.label}>{s.title}:</span>
                    <input
                        className={styles.titleInput}
                        type="text"
                        value={this.props.htmlTitle || ''}
                        onChange={this.handleTitleChange}
                    />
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
                        {this.props.htmlContent ?
                            <textarea
                                className={styles.codeArea}
                                value={this.props.htmlContent}
                                readOnly
                            /> :
                            <div className={`${styles.codeArea} ${styles.empty}`}>{s.empty}</div>
                        }
                    </div>
                    <div className={styles.previewPane}>
                        <div className={styles.paneTitle}>{s.preview}</div>
                        <iframe
                            className={styles.previewFrame}
                            title="HTML preview"
                            sandbox="allow-same-origin"
                            srcDoc={preview}
                        />
                    </div>
                </div>
            </div>
        );
    }
}

HtmlTab.propTypes = {
    vm: PropTypes.object.isRequired,
    isVisible: PropTypes.bool,
    locale: PropTypes.string,
    htmlContent: PropTypes.string,
    htmlTitle: PropTypes.string,
    cssContent: PropTypes.string,
    dispatchSetHtmlContent: PropTypes.func.isRequired,
    dispatchSetHtmlTitle: PropTypes.func.isRequired
};

const mapStateToProps = state => ({
    locale: state.locales.locale,
    htmlContent: state.scratchGui.kaizouExtensions.htmlContent,
    htmlTitle: state.scratchGui.kaizouExtensions.htmlTitle,
    cssContent: state.scratchGui.kaizouExtensions.cssContent
});

const mapDispatchToProps = dispatch => ({
    dispatchSetHtmlContent: content => dispatch(setHtmlContent(content)),
    dispatchSetHtmlTitle: title => dispatch(setHtmlTitle(title))
});

export default connect(mapStateToProps, mapDispatchToProps)(HtmlTab);
