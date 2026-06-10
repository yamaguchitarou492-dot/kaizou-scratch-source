import paper from '@scratch/paper';
import {connect} from 'react-redux';
import bindAll from 'lodash.bindall';
import PropTypes from 'prop-types';
import React from 'react';

import FontDropdownComponent from '../components/font-dropdown/font-dropdown.jsx';
import Fonts from '../lib/fonts';
import {changeFont} from '../reducers/font';
import {getSelectedLeafItems} from '../helper/selection';
import styles from '../components/font-dropdown/font-dropdown.css';

class FontDropdown extends React.Component {
    constructor (props) {
        super(props);
        bindAll(this, [
            'getFontStyle',
            'getFontName',
            'handleChangeFontSerif',
            'handleChangeFontSansSerif',
            'handleChangeFontHandwriting',
            'handleChangeFontMarker',
            'handleChangeFontCurly',
            'handleChangeFontPixel',
            'handleChangeFontChinese',
            'handleChangeFontJapanese',
            'handleChangeFontKorean',
            'handleOpenDropdown',
            'handleClickOutsideDropdown',
            'setDropdown',
            'handleChoose',
            // Kaizou: custom uploaded fonts
            'loadCustomFonts',
            'handleHoverCustom',
            'handleNewFont',
            'handleFileChange',
            'setFileInput'
        ]);
        this.state = {customFonts: []};
    }
    componentDidMount () {
        this.loadCustomFonts();
    }
    // ---- Kaizou: uploaded custom fonts -------------------------------------
    // Fonts uploaded via the 新規フォント button are stored on the server
    // (GET/POST /api/fonts). We fetch the shared list, register each into
    // document.fonts (via window.kaizouFonts from the editor bridge) so paper.js
    // renders them, and mutate the shared Fonts map so text-mode's enum-membership
    // guard does not reset the selection back to Sans Serif.
    loadCustomFonts () {
        fetch('/api/fonts', {credentials: 'same-origin'})
            .then(r => r.json())
            .then(j => {
                const fonts = (j && j.fonts) || [];
                const kf = window.kaizouFonts || {};
                const register = kf.register || (() => Promise.resolve());
                fonts.forEach(f => {
                    Fonts[f.hash] = f.family;
                    register(f.family, f.hash, f.format);
                });
                this.setState({customFonts: fonts.map(f =>
                    ({family: f.family, hash: f.hash, format: f.format}))});
            })
            .catch(() => { /* fonts are optional */ });
    }
    handleHoverCustom (family) {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(family);
        }
    }
    handleNewFont () {
        if (this.fileInput) this.fileInput.click();
    }
    handleFileChange (e) {
        const input = e.target;
        const file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        const match = (/\.(ttf|otf|woff2|woff)$/i).exec(file.name);
        const ext = match ? match[1].toLowerCase() : null;
        const kf = window.kaizouFonts || {};
        const crash = kf.showCatCrash || (d => window.alert(d));
        const toast = kf.toast || (() => {});
        if (!ext) {
            toast('対応していない形式です（.ttf / .otf / .woff / .woff2）', 'err');
            return;
        }
        if (file.size > (kf.MAX_BYTES || (2 * 1024 * 1024))) {
            crash(kf.CRASH_DETAIL);
            return;
        }
        toast('アップロード中…');
        fetch(`/api/fonts?ext=${encodeURIComponent(ext)}&name=${encodeURIComponent(file.name)}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/octet-stream'},
            body: file
        })
            .then(r => r.json().then(j => ({status: r.status, ok: r.ok, j})))
            .then(({status, ok, j}) => {
                if (status === 413 || (j && j.code === 'FONT_TOO_LARGE')) {
                    crash(kf.CRASH_DETAIL);
                    return;
                }
                if (status === 401) {
                    toast('フォントの保存にはログインが必要です', 'err');
                    return;
                }
                if (!ok || !j || !j.family) {
                    toast(`アップロード失敗: ${(j && j.error) || status}`, 'err');
                    return;
                }
                Fonts[j.hash] = j.family;
                const register = kf.register || (() => Promise.resolve());
                Promise.resolve(register(j.family, j.hash, j.format)).then(() => {
                    this.setState(state => ({
                        customFonts: state.customFonts.some(x => x.family === j.family) ?
                            state.customFonts :
                            state.customFonts.concat([{family: j.family, hash: j.hash, format: j.format}])
                    }));
                    this.props.changeFont(j.family);
                    this.props.onUpdateImage();
                    toast(j.deduped ?
                        `同じフォントがありました → 「${j.family}」` :
                        `追加しました → 「${j.family}」`, 'ok');
                });
            })
            .catch(err => {
                toast(`アップロード失敗: ${err.message}`, 'err');
            });
    }
    setFileInput (el) {
        this.fileInput = el;
    }
    getFontStyle (font) {
        switch (font) {
        case Fonts.SERIF:
            return styles.serif;
        case Fonts.SANS_SERIF:
            return styles.sansSerif;
        case Fonts.HANDWRITING:
            return styles.handwriting;
        case Fonts.MARKER:
            return styles.marker;
        case Fonts.CURLY:
            return styles.curly;
        case Fonts.PIXEL:
            return styles.pixel;
        case Fonts.CHINESE:
            return styles.chinese;
        case Fonts.JAPANESE:
            return styles.japanese;
        case Fonts.KOREAN:
            return styles.korean;
        default:
            return '';
        }
    }
    getFontName (font) {
        switch (font) {
        case Fonts.CHINESE:
            return '中文';
        case Fonts.KOREAN:
            return '한국어';
        case Fonts.JAPANESE:
            return '日本語';
        default:
            return font;
        }
    }
    handleChangeFontSansSerif () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.SANS_SERIF);
        }
    }
    handleChangeFontSerif () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.SERIF);
        }
    }
    handleChangeFontHandwriting () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.HANDWRITING);
        }
    }
    handleChangeFontMarker () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.MARKER);
        }
    }
    handleChangeFontCurly () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.CURLY);
        }
    }
    handleChangeFontPixel () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.PIXEL);
        }
    }
    handleChangeFontChinese () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.CHINESE);
        }
    }
    handleChangeFontJapanese () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.JAPANESE);
        }
    }
    handleChangeFontKorean () {
        if (this.dropDown.isOpen()) {
            this.props.changeFont(Fonts.KOREAN);
        }
    }
    handleChoose () {
        if (this.dropDown.isOpen()) {
            this.dropDown.handleClosePopover();
            this.props.onUpdateImage();
        }
    }
    handleOpenDropdown () {
        this.savedFont = this.props.font;
        this.savedSelection = getSelectedLeafItems();
    }
    handleClickOutsideDropdown (e) {
        e.stopPropagation();
        this.dropDown.handleClosePopover();

        // Cancel font change
        for (const item of this.savedSelection) {
            if (item instanceof paper.PointText) {
                item.font = this.savedFont;
            }
        }

        this.props.changeFont(this.savedFont);
        this.savedFont = null;
        this.savedSelection = null;
    }
    setDropdown (element) {
        this.dropDown = element;
    }
    render () {
        return (
            <FontDropdownComponent
                componentRef={this.setDropdown}
                customFonts={this.state.customFonts}
                font={this.props.font}
                getFontName={this.getFontName}
                getFontStyle={this.getFontStyle}
                onChoose={this.handleChoose}
                onClickOutsideDropdown={this.handleClickOutsideDropdown}
                onFileChange={this.handleFileChange}
                onHoverChinese={this.handleChangeFontChinese}
                onHoverCurly={this.handleChangeFontCurly}
                onHoverCustom={this.handleHoverCustom}
                onHoverHandwriting={this.handleChangeFontHandwriting}
                onHoverJapanese={this.handleChangeFontJapanese}
                onHoverKorean={this.handleChangeFontKorean}
                onHoverMarker={this.handleChangeFontMarker}
                onHoverPixel={this.handleChangeFontPixel}
                onHoverSansSerif={this.handleChangeFontSansSerif}
                onHoverSerif={this.handleChangeFontSerif}
                onNewFont={this.handleNewFont}
                onOpenDropdown={this.handleOpenDropdown}
                setFileInput={this.setFileInput}
            />
        );
    }
}

FontDropdown.propTypes = {
    changeFont: PropTypes.func.isRequired,
    font: PropTypes.string,
    onUpdateImage: PropTypes.func.isRequired
};

const mapStateToProps = state => ({
    font: state.scratchPaint.font
});
const mapDispatchToProps = dispatch => ({
    changeFont: font => {
        dispatch(changeFont(font));
    }
});

export default connect(
    mapStateToProps,
    mapDispatchToProps
)(FontDropdown);
