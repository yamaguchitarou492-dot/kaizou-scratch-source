#!/usr/bin/env node
// Generates a sample Kaizou-Scratch project (sample-page.sb3) that uses
// the HTML and CSS extensions. Drop the resulting .sb3 into the editor
// (File → Load from your computer).
//
// Run: node scripts/build-sample-sb3.js

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const JSZip = require(path.join(__dirname, '..', 'scratch-gui', 'node_modules', 'jszip'));

const OUTPUT = path.resolve(__dirname, '..', 'sample-page.sb3');

const md5 = buf => crypto.createHash('md5').update(buf).digest('hex');

// Helpers for block construction ------------------------------------------------

let nextId = 0;
const id = () => {
    nextId += 1;
    return `kz-blk-${nextId.toString(36).padStart(4, '0')}`;
};

const blocks = {};

const addBlock = (block, blockId = id()) => {
    blocks[blockId] = block;
    return blockId;
};

// String / number / color primitive shadow input shapes.
// In sb3, inputs are: [TYPE, [PRIMITIVE_TYPE, value]]
// TYPE 1 = shadow only, 3 = obscured shadow (block + shadow)
// PRIMITIVE_TYPE 4 = number, 10 = string, 9 = color
const strInput = value => [1, [10, String(value)]];
const numInput = value => [1, [4, String(value)]];
const colorInput = value => [1, [9, String(value)]];

// Menu shadow block: opcode = `{extensionId}_menu_{menuName}`
const menuShadow = (extensionId, menuName, value, parentId) => {
    const blockId = id();
    blocks[blockId] = {
        opcode: `${extensionId}_menu_${menuName}`,
        next: null,
        parent: parentId,
        inputs: {},
        fields: {[menuName]: [String(value), null]},
        shadow: true,
        topLevel: false
    };
    return blockId;
};

// Build a linear stack of HTML/CSS extension blocks below a hat block.
// `steps` is an array of {opcode, inputs?, menus?}. menus is {INPUT_NAME: {ext, menu, value}}.
const buildStack = (hatBlockSpec, steps) => {
    const hatId = id();
    const stepIds = steps.map(() => id());

    blocks[hatId] = Object.assign(
        {
            next: stepIds[0] || null,
            parent: null,
            inputs: {},
            fields: {},
            shadow: false,
            topLevel: true,
            x: 80,
            y: 80
        },
        hatBlockSpec
    );

    steps.forEach((step, i) => {
        const myId = stepIds[i];
        const inputs = {};
        if (step.inputs) {
            for (const k of Object.keys(step.inputs)) inputs[k] = step.inputs[k];
        }
        if (step.menus) {
            for (const k of Object.keys(step.menus)) {
                const m = step.menus[k];
                inputs[k] = [1, menuShadow(m.ext, m.menu, m.value, myId)];
            }
        }
        blocks[myId] = {
            opcode: step.opcode,
            next: stepIds[i + 1] || null,
            parent: i === 0 ? hatId : stepIds[i - 1],
            inputs,
            fields: {},
            shadow: false,
            topLevel: false
        };
    });
};

// Build the program ------------------------------------------------------------

buildStack(
    {opcode: 'event_whenflagclicked'},
    [
        // Reset everything
        {opcode: 'html_clearHtml'},
        {opcode: 'css_clearCss'},

        // Page title
        {opcode: 'html_setTitle', inputs: {TITLE: strInput('My Kaizou Page')}},

        // Heading + intro paragraph
        {
            opcode: 'html_addHeading',
            inputs: {TEXT: strInput('Welcome to Kaizou-Scratch!')},
            menus: {LEVEL: {ext: 'html', menu: 'levels', value: '1'}}
        },
        {
            opcode: 'html_addParagraph',
            inputs: {TEXT: strInput('This page was built entirely from Scratch blocks.')}
        },
        {
            opcode: 'html_addHeading',
            inputs: {TEXT: strInput('Things I learned today')},
            menus: {LEVEL: {ext: 'html', menu: 'levels', value: '2'}}
        },

        // A list
        {
            opcode: 'html_addList',
            inputs: {ITEMS: strInput('HTML, CSS, blocks are fun')},
            menus: {TYPE: {ext: 'html', menu: 'listTypes', value: 'ul'}}
        },

        // An image
        {
            opcode: 'html_addImage',
            inputs: {
                URL: strInput('https://placehold.co/300x150/E44F26/ffffff?text=HTML+%2B+CSS'),
                ALT: strInput('demo image')
            }
        },

        // A link
        {
            opcode: 'html_addLink',
            inputs: {
                TEXT: strInput('Visit Scratch'),
                URL: strInput('https://scratch.mit.edu')
            }
        },

        {opcode: 'html_addLineBreak'},

        // A button
        {opcode: 'html_addButton', inputs: {LABEL: strInput('Click me')}},

        // ----- CSS styling -----
        {
            opcode: 'css_setBackground',
            inputs: {
                SELECTOR: strInput('body'),
                COLOR: colorInput('#fffbe6')
            }
        },
        {
            opcode: 'css_setFontFamily',
            inputs: {
                SELECTOR: strInput('body'),
                FONT: strInput('system-ui, sans-serif')
            }
        },
        {
            opcode: 'css_setPadding',
            inputs: {
                SELECTOR: strInput('body'),
                SIZE: numInput(24)
            }
        },
        {
            opcode: 'css_setColor',
            inputs: {
                SELECTOR: strInput('h1'),
                COLOR: colorInput('#e44f26')
            }
        },
        {
            opcode: 'css_setColor',
            inputs: {
                SELECTOR: strInput('h2'),
                COLOR: colorInput('#1572b6')
            }
        },
        {
            opcode: 'css_setFontSize',
            inputs: {SELECTOR: strInput('p'), SIZE: numInput(18)}
        },
        {
            opcode: 'css_setBorder',
            inputs: {
                SELECTOR: strInput('button'),
                W: numInput(2),
                COLOR: colorInput('#1572b6')
            }
        },
        {
            opcode: 'css_setProperty',
            inputs: {
                SELECTOR: strInput('button'),
                PROP: strInput('border-radius'),
                VALUE: strInput('999px')
            }
        },
        {
            opcode: 'css_setProperty',
            inputs: {
                SELECTOR: strInput('button'),
                PROP: strInput('padding'),
                VALUE: strInput('8px 24px')
            }
        },
        {
            opcode: 'css_setProperty',
            inputs: {
                SELECTOR: strInput('img'),
                PROP: strInput('border-radius'),
                VALUE: strInput('12px')
            }
        }
    ]
);

// Assets ------------------------------------------------------------------------

const backdropSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#fffbe6"/><text x="240" y="160" font-family="system-ui,sans-serif" font-size="36" font-weight="bold" text-anchor="middle" fill="#e44f26">Kaizou-Scratch</text><text x="240" y="210" font-family="system-ui,sans-serif" font-size="20" text-anchor="middle" fill="#1572b6">HTML + CSS sample</text><text x="240" y="260" font-family="system-ui,sans-serif" font-size="14" text-anchor="middle" fill="#575e75">Click the green flag, then open the HTML / CSS tab.</text></svg>`,
    'utf8'
);
const backdropMd5 = md5(backdropSvg);

const project = {
    targets: [
        {
            isStage: true,
            name: 'Stage',
            variables: {},
            lists: {},
            broadcasts: {},
            blocks,
            comments: {},
            currentCostume: 0,
            costumes: [
                {
                    name: 'kaizou-backdrop',
                    bitmapResolution: 1,
                    dataFormat: 'svg',
                    assetId: backdropMd5,
                    md5ext: `${backdropMd5}.svg`,
                    rotationCenterX: 240,
                    rotationCenterY: 180
                }
            ],
            sounds: [],
            volume: 100,
            layerOrder: 0,
            tempo: 60,
            videoTransparency: 50,
            videoState: 'on',
            textToSpeechLanguage: null
        }
    ],
    monitors: [],
    extensions: ['html', 'css'],
    meta: {
        semver: '3.0.0',
        vm: '5.0.300',
        agent: 'kaizou-scratch sample generator'
    }
};

// Bundle -----------------------------------------------------------------------

(async () => {
    const zip = new JSZip();
    zip.file('project.json', JSON.stringify(project));
    zip.file(`${backdropMd5}.svg`, backdropSvg);

    const buf = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: {level: 6}
    });
    fs.writeFileSync(OUTPUT, buf);

    console.log(`Wrote ${OUTPUT}  (${buf.length} bytes)`);
    console.log('Load it in the editor: File → Load from your computer → sample-page.sb3');

    // Also write a preview .html showing what the blocks would generate, so you can
    // see the result without opening the editor.
    const Html = require(path.join(__dirname, '..', 'scratch-gui', 'node_modules', 'scratch-vm', 'src', 'extensions', 'scratch3_html'));
    const Css = require(path.join(__dirname, '..', 'scratch-gui', 'node_modules', 'scratch-vm', 'src', 'extensions', 'scratch3_css'));
    const stubRuntime = {kaizou: {}, emit: () => {}};
    const h = new Html(stubRuntime);
    const c = new Css(stubRuntime);
    // Replay the same operations the SB3 will perform when the green flag is clicked.
    // (Kept inline so the preview file stays a single source of truth with the blocks above.)
    h.clearHtml(); c.clearCss();
    h.setTitle({TITLE: 'My Kaizou Page'});
    h.addHeading({LEVEL: '1', TEXT: 'Welcome to Kaizou-Scratch!'});
    h.addParagraph({TEXT: 'This page was built entirely from Scratch blocks.'});
    h.addHeading({LEVEL: '2', TEXT: 'Things I learned today'});
    h.addList({TYPE: 'ul', ITEMS: 'HTML, CSS, blocks are fun'});
    h.addImage({URL: 'https://placehold.co/300x150/E44F26/ffffff?text=HTML+%2B+CSS', ALT: 'demo image'});
    h.addLink({TEXT: 'Visit Scratch', URL: 'https://scratch.mit.edu'});
    h.addLineBreak();
    h.addButton({LABEL: 'Click me'});
    c.setBackground({SELECTOR: 'body', COLOR: '#fffbe6'});
    c.setFontFamily({SELECTOR: 'body', FONT: 'system-ui, sans-serif'});
    c.setPadding({SELECTOR: 'body', SIZE: 24});
    c.setColor({SELECTOR: 'h1', COLOR: '#e44f26'});
    c.setColor({SELECTOR: 'h2', COLOR: '#1572b6'});
    c.setFontSize({SELECTOR: 'p', SIZE: 18});
    c.setBorder({SELECTOR: 'button', W: 2, COLOR: '#1572b6'});
    c.setProperty({SELECTOR: 'button', PROP: 'border-radius', VALUE: '999px'});
    c.setProperty({SELECTOR: 'button', PROP: 'padding', VALUE: '8px 24px'});
    c.setProperty({SELECTOR: 'img', PROP: 'border-radius', VALUE: '12px'});

    const previewPath = path.resolve(__dirname, '..', 'sample-page.html');
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${stubRuntime.kaizou.htmlTitle}</title>
<style>
${stubRuntime.kaizou.cssBody}</style>
</head>
<body>
${stubRuntime.kaizou.htmlBody}</body>
</html>
`;
    fs.writeFileSync(previewPath, fullHtml, 'utf8');
    console.log(`Wrote ${previewPath}  (preview of the same project rendered to plain HTML)`);
})().catch(err => {
    console.error(err);
    process.exit(1);
});
