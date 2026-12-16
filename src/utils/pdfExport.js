/**
 * Zero-dependency client-side PDF builder that embeds JPEG canvas snapshots
 * into exact A4 Portrait (595.28 x 841.89 pt) or A4 Landscape (841.89 x 595.28 pt) pages.
 */

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

const dataUrlToUint8Array = (dataUrl) => {
    const base64 = dataUrl.split(',')[1] || '';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

/**
 * Builds a valid multi-page PDF Blob from an array of HTMLCanvasElement pages.
 * @param {Array<{ canvas: HTMLCanvasElement, isLandscape?: boolean }>} pages
 * @param {boolean} defaultIsLandscape
 * @returns {Blob}
 */
export const buildPdfFromCanvasPages = (pages, defaultIsLandscape = false) => {
    const encoder = new TextEncoder();
    const chunks = [];
    let byteOffset = 0;

    const pushBytes = (bytes) => {
        chunks.push(bytes);
        byteOffset += bytes.length;
    };

    const pushText = (text) => {
        pushBytes(encoder.encode(text));
    };

    // Object numbering:
    // 1: Catalog
    // 2: Pages
    // For each page i (0..N-1):
    //   pageObj = 3 + i * 3
    //   contentObj = 3 + i * 3 + 1
    //   imageObj = 3 + i * 3 + 2
    const pageCount = pages.length;
    const totalObjects = 2 + pageCount * 3;
    const offsets = new Array(totalObjects + 1).fill(0);

    pushText('%PDF-1.4\n');
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    // 1: Catalog
    offsets[1] = byteOffset;
    pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // 2: Pages
    const kidsRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    offsets[2] = byteOffset;
    pushText(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`);

    for (let i = 0; i < pageCount; i++) {
        const { canvas, isLandscape } = pages[i];
        const landscape = typeof isLandscape === 'boolean' ? isLandscape : defaultIsLandscape;
        const pageW = landscape ? A4_HEIGHT_PT : A4_WIDTH_PT;
        const pageH = landscape ? A4_WIDTH_PT : A4_HEIGHT_PT;

        const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
        const jpegBytes = dataUrlToUint8Array(jpegDataUrl);

        const pageObjId = 3 + i * 3;
        const contentObjId = pageObjId + 1;
        const imageObjId = pageObjId + 2;
        const imgName = `Im${i}`;

        const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/${imgName} Do\nQ\n`;
        const contentBytes = encoder.encode(contentStream);

        // Page object
        offsets[pageObjId] = byteOffset;
        pushText(
            `${pageObjId} 0 obj\n` +
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
            `/Resources << /XObject << /${imgName} ${imageObjId} 0 R >> >> ` +
            `/Contents ${contentObjId} 0 R >>\nendobj\n`
        );

        // Content stream object
        offsets[contentObjId] = byteOffset;
        pushText(`${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
        pushBytes(contentBytes);
        pushText('\nendstream\nendobj\n');

        // Image XObject
        offsets[imageObjId] = byteOffset;
        pushText(
            `${imageObjId} 0 obj\n` +
            `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} ` +
            `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
        );
        pushBytes(jpegBytes);
        pushText('\nendstream\nendobj\n');
    }

    // Cross-reference table
    const xrefOffset = byteOffset;
    pushText(`xref\n0 ${totalObjects + 1}\n`);
    pushText('0000000000 65535 f \n');
    for (let id = 1; id <= totalObjects; id++) {
        pushText(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    }

    pushText(
        `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    );

    return new Blob(chunks, { type: 'application/pdf' });
};

/**
 * Triggers browser download for a Blob.
 * @param {Blob} blob
 * @param {string} filename
 */
export const downloadPdfBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
