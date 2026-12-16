"use client";
import { useState, useEffect, useRef, useMemo } from 'react';
import { db } from '../../../lib/firebase';
import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc, deleteField, writeBatch } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { useCategories } from '../../../context/CategoryContext';
import { getDirectDriveLink } from '../../../utils/productUtils';
import { extractNamePriceRowsFromSheet, matchExcelRowsToProducts } from '../../../utils/excelOfferMatch';
import { buildPdfFromCanvasPages, downloadPdfBlob } from '../../../utils/pdfExport';
import { FaImage, FaTrash, FaCheck, FaTimes, FaUndo, FaSearch, FaPencilAlt, FaBookmark, FaSave, FaFileExcel, FaUpload, FaDownload, FaCheckCircle, FaExclamationTriangle, FaPlus, FaPrint, FaFilePdf, FaSlidersH, FaBoxOpen, FaSyncAlt, FaExpand, FaCompress } from 'react-icons/fa';

const getProxiedImageUrl = (url) => {
    if (!url) return '/categories/default.png';
    const directLink = getDirectDriveLink(url);
    if (!directLink) return '/categories/default.png';
    if (directLink.startsWith('/') || directLink.startsWith('data:')) {
        return directLink;
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/api/proxy-image?url=${encodeURIComponent(directLink)}`;
};

const SHEET_LAYOUT_OPTIONS = [
    { id: 'portrait_12', title: '3x4 Portrait', subtitle: '12 Tags (Standard)', itemsPerPage: 12, cols: 3, rows: 4, gridColsClass: 'grid-cols-3', footerLabel: '3×4 Grid (12 Tags)', isLandscape: false, isHorizontalTag: false },
    { id: 'portrait', title: '3x5 Portrait', subtitle: '15 Tags', itemsPerPage: 15, cols: 3, rows: 5, gridColsClass: 'grid-cols-3', footerLabel: '3×5 Grid (15 Tags)', isLandscape: false, isHorizontalTag: false },
    { id: 'landscape_1', title: '1x1 Landscape', subtitle: '1 Single Tag', itemsPerPage: 1, cols: 1, rows: 1, gridColsClass: 'grid-cols-1', footerLabel: '1×1 Grid (1 Single Tag)', isLandscape: true, isHorizontalTag: true },
    { id: 'landscape_2', title: '2x1 Landscape', subtitle: '2 Large Tags', itemsPerPage: 2, cols: 2, rows: 1, gridColsClass: 'grid-cols-2', footerLabel: '2×1 Grid (2 Tags)', isLandscape: true, isHorizontalTag: false },
    { id: 'landscape_3', title: '1x3 Landscape', subtitle: '3 Strip Tags', itemsPerPage: 3, cols: 1, rows: 3, gridColsClass: 'grid-cols-1', footerLabel: '1×3 Grid (3 Tags)', isLandscape: true, isHorizontalTag: true },
    { id: 'landscape_4', title: '2x2 Landscape', subtitle: '4 Heavy Tags', itemsPerPage: 4, cols: 2, rows: 2, gridColsClass: 'grid-cols-2', footerLabel: '2×2 Grid (4 Tags)', isLandscape: true, isHorizontalTag: true },
    { id: 'landscape_6', title: '3x2 Landscape', subtitle: '6 Large Tags', itemsPerPage: 6, cols: 3, rows: 2, gridColsClass: 'grid-cols-3', footerLabel: '3×2 Grid (6 Tags)', isLandscape: true, isHorizontalTag: false },
    { id: 'landscape_12', title: '4x3 Landscape', subtitle: '12 Tags', itemsPerPage: 12, cols: 4, rows: 3, gridColsClass: 'grid-cols-4', footerLabel: '4×3 Grid (12 Tags)', isLandscape: true, isHorizontalTag: false },
    { id: 'landscape', title: '4x4 Landscape', subtitle: '16 Tags', itemsPerPage: 16, cols: 4, rows: 4, gridColsClass: 'grid-cols-4', footerLabel: '4×4 Grid (16 Tags)', isLandscape: true, isHorizontalTag: false },
];

const SHEET_LAYOUT_MAP = Object.fromEntries(SHEET_LAYOUT_OPTIONS.map((opt) => [opt.id, opt]));

const getSheetLayoutConfig = (layout = 'portrait_12') => SHEET_LAYOUT_MAP[layout] || SHEET_LAYOUT_MAP.landscape;

const getDynamicTitleStyle = (name, layout = 'landscape') => {
    const len = (name || '').length;
    let fontSize = '16px';

    if (layout === 'landscape_1') {
        if (len <= 10) fontSize = '64px';
        else if (len <= 16) fontSize = '54px';
        else if (len <= 24) fontSize = '44px';
        else if (len <= 34) fontSize = '36px';
        else fontSize = '28px';
    } else if (layout === 'landscape_2') {
        if (len <= 10) fontSize = '42px';
        else if (len <= 16) fontSize = '35px';
        else if (len <= 24) fontSize = '29px';
        else if (len <= 34) fontSize = '24px';
        else fontSize = '20px';
    } else if (layout === 'landscape_3') {
        if (len <= 10) fontSize = '40px';
        else if (len <= 16) fontSize = '34px';
        else if (len <= 24) fontSize = '28px';
        else if (len <= 34) fontSize = '22px';
        else fontSize = '18px';
    } else if (layout === 'landscape_4') {
        if (len <= 10) fontSize = '36px';
        else if (len <= 16) fontSize = '30px';
        else if (len <= 24) fontSize = '24px';
        else if (len <= 34) fontSize = '20px';
        else fontSize = '17px';
    } else if (layout === 'landscape_6') {
        if (len <= 10) fontSize = '26px';
        else if (len <= 16) fontSize = '22px';
        else if (len <= 24) fontSize = '18px';
        else if (len <= 34) fontSize = '15px';
        else fontSize = '13px';
    } else if (layout === 'landscape_12') {
        if (len <= 10) fontSize = '20px';
        else if (len <= 16) fontSize = '17px';
        else if (len <= 24) fontSize = '14px';
        else if (len <= 34) fontSize = '12px';
        else fontSize = '11px';
    } else if (layout === 'portrait_12') {
        // 3x4 Portrait (12 Tags - Standard Matching Uploaded Tags)
        if (len <= 10) fontSize = '22px';
        else if (len <= 16) fontSize = '18px';
        else if (len <= 24) fontSize = '15px';
        else if (len <= 34) fontSize = '13px';
        else fontSize = '11.5px';
    } else if (layout === 'portrait') {
        if (len <= 10) fontSize = '19px';
        else if (len <= 16) fontSize = '16px';
        else if (len <= 24) fontSize = '13.5px';
        else if (len <= 34) fontSize = '12px';
        else fontSize = '10.5px';
    } else {
        // default 4x4 landscape (16 tags)
        if (len <= 10) fontSize = '18px';
        else if (len <= 16) fontSize = '15px';
        else if (len <= 24) fontSize = '13px';
        else if (len <= 34) fontSize = '11.5px';
        else fontSize = '10px';
    }

    return {
        fontSize,
        fontFamily: "'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        fontWeight: '900',
        lineHeight: '1.08',
        color: '#000000',
        textTransform: 'uppercase',
        textAlign: 'center',
        wordBreak: 'break-word',
    };
};

const getDynamicPriceStyle = (price, layout = 'landscape') => {
    const text = `₹${Number(price || 0).toFixed(2)}`;
    const len = text.length;
    let fontSize = '24px';

    if (layout === 'landscape_1') {
        if (len <= 6) fontSize = '90px';
        else if (len <= 8) fontSize = '72px';
        else if (len <= 10) fontSize = '58px';
        else fontSize = '48px';
    } else if (layout === 'landscape_2') {
        if (len <= 6) fontSize = '66px';
        else if (len <= 8) fontSize = '56px';
        else if (len <= 10) fontSize = '46px';
        else fontSize = '38px';
    } else if (layout === 'landscape_3') {
        if (len <= 6) fontSize = '58px';
        else if (len <= 8) fontSize = '50px';
        else if (len <= 10) fontSize = '42px';
        else fontSize = '36px';
    } else if (layout === 'landscape_4') {
        if (len <= 6) fontSize = '52px';
        else if (len <= 8) fontSize = '44px';
        else if (len <= 10) fontSize = '38px';
        else fontSize = '32px';
    } else if (layout === 'landscape_6') {
        if (len <= 6) fontSize = '42px';
        else if (len <= 8) fontSize = '36px';
        else if (len <= 10) fontSize = '30px';
        else fontSize = '26px';
    } else if (layout === 'landscape_12') {
        if (len <= 6) fontSize = '30px';
        else if (len <= 8) fontSize = '26px';
        else if (len <= 10) fontSize = '22px';
        else fontSize = '19px';
    } else if (layout === 'portrait_12') {
        // 3x4 Portrait (12 Tags - Standard Matching Uploaded Tags)
        if (len <= 6) fontSize = '34px';
        else if (len <= 8) fontSize = '29px';
        else if (len <= 10) fontSize = '25px';
        else fontSize = '22px';
    } else if (layout === 'portrait') {
        if (len <= 6) fontSize = '28px';
        else if (len <= 8) fontSize = '24px';
        else if (len <= 10) fontSize = '21px';
        else fontSize = '18px';
    } else {
        // default 4x4 landscape (16 tags)
        if (len <= 6) fontSize = '26px';
        else if (len <= 8) fontSize = '22px';
        else if (len <= 10) fontSize = '19px';
        else fontSize = '16px';
    }

    return {
        fontSize,
        fontFamily: "'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        fontWeight: '900',
        lineHeight: '1.05',
        color: '#000000',
        backgroundColor: '#ffff00',
        padding: '0.04em 0.22em',
        borderRadius: '3px',
        display: 'inline-block',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
    };
};

const getDynamicUnitStyle = (layout = 'landscape') => {
    let fontSize = '14px';
    if (layout === 'landscape_1') {
        fontSize = '46px';
    } else if (layout === 'landscape_2') {
        fontSize = '38px';
    } else if (layout === 'landscape_3') {
        fontSize = '40px';
    } else if (layout === 'landscape_4') {
        fontSize = '34px';
    } else if (layout === 'landscape_6') {
        fontSize = '28px';
    } else if (layout === 'landscape_12') {
        fontSize = '21px';
    } else if (layout === 'portrait_12') {
        fontSize = '24px';
    } else if (layout === 'portrait') {
        fontSize = '20px';
    } else {
        fontSize = '18px';
    }
    return {
        fontSize,
        fontFamily: "'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        fontWeight: '900',
        lineHeight: '1',
        color: '#000000',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
    };
};

const getDynamicUnitFontSize = (layout = 'landscape') => {
    if (layout === 'landscape_1') return '34px';
    if (layout === 'landscape_2') return '26px';
    if (layout === 'landscape_3') return '26px';
    if (layout === 'landscape_4') return '22px';
    if (layout === 'landscape_6') return '18px';
    if (layout === 'landscape_12') return '14px';
    if (layout === 'portrait_12') return '16px';
    if (layout === 'portrait') return '13px';
    return '11px';
};

const getDynamicBadgeFontSize = (layout = 'landscape') => {
    if (layout === 'landscape_1') return '24px';
    if (layout === 'landscape_2') return '18px';
    if (layout === 'landscape_3') return '16px';
    if (layout === 'landscape_4') return '15px';
    if (layout === 'landscape_6') return '13px';
    if (layout === 'landscape_12') return '11px';
    if (layout === 'portrait_12') return '11px';
    if (layout === 'portrait') return '9.5px';
    return '10px';
};

const getSheetLogoStyle = (layout = 'portrait_12', showProductImages = true) => {
    let height = '42px';
    if (layout === 'landscape_1') {
        height = showProductImages ? '96px' : '116px';
    } else if (layout === 'landscape_2') {
        height = showProductImages ? '82px' : '98px';
    } else if (layout === 'landscape_3') {
        height = showProductImages ? '50px' : '62px';
    } else if (layout === 'landscape_4') {
        height = showProductImages ? '62px' : '74px';
    } else if (layout === 'landscape_6') {
        height = showProductImages ? '58px' : '70px';
    } else if (layout === 'portrait_12') {
        height = showProductImages ? '46px' : '56px';
    } else if (layout === 'portrait') {
        height = showProductImages ? '38px' : '46px';
    } else if (layout === 'landscape_12') {
        height = showProductImages ? '44px' : '54px';
    } else {
        // default 4x4 landscape (16 tags)
        height = showProductImages ? '34px' : '42px';
    }

    return {
        height,
        width: 'auto',
        maxWidth: '85%',
        objectFit: 'contain',
    };
};

const getPosterDynamicTitleStyle = (name, layout, isLandscape = false) => {
    const len = (name || '').length;
    let baseSize = isLandscape ? 22 : 24; // Default for '8'
    if (layout === '1') {
        baseSize = isLandscape ? 48 : 60;
    } else if (layout === '2_landscape' || (layout === '2' && isLandscape)) {
        baseSize = 44;
    } else if (layout === '3_landscape' || (layout === '3' && isLandscape)) {
        baseSize = 32;
    } else if (layout === '2_portrait' || layout === '2') {
        baseSize = 38;
    } else if (layout === '4') {
        baseSize = isLandscape ? 36 : 48;
    } else if (layout === '6') {
        baseSize = isLandscape ? 28 : 34;
    } else if (layout === '12') {
        baseSize = isLandscape ? 16 : 18;
    } else if (layout === '16') {
        baseSize = isLandscape ? 12 : 14;
    }

    let sizeFactor = 1.0;
    if (len > 30) {
        sizeFactor = 0.65;
    } else if (len > 18) {
        sizeFactor = 0.8;
    }

    const finalSize = Math.round(baseSize * sizeFactor);
    return {
        fontSize: `${finalSize}px`,
        fontFamily: 'var(--font-anton), Anton, Impact, sans-serif',
        fontWeight: 'normal',
        lineHeight: '1.1',
        color: '#000000',
        textTransform: 'uppercase',
        textAlign: 'center',
        wordBreak: 'break-word',
        WebkitTextStroke: (layout === '1' || layout === '2_landscape' || layout === '3_landscape' || layout === '2_portrait' || layout === '2' || layout === '4' || layout === '6') ? '1.5px #ffffff' : '1px #ffffff',
        paintOrder: 'stroke fill',
        textShadow: '0px 0px 6px #ffffff, 0px 0px 6px #ffffff, 0px 0px 6px #ffffff'
    };
};

const getPosterDynamicPriceStyle = (price, layout) => {
    const text = `₹${Number(price || 0).toFixed(2)}`;
    const len = text.length;
    let baseSize = 32; // Default for '8'
    if (layout === '1') {
        baseSize = 96;
    } else if (layout === '2_landscape') {
        baseSize = 72;
    } else if (layout === '3_landscape') {
        baseSize = 52;
    } else if (layout === '2_portrait' || layout === '2') {
        baseSize = 56;
    } else if (layout === '4') {
        baseSize = 64;
    } else if (layout === '6') {
        baseSize = 46;
    } else if (layout === '12') {
        baseSize = 26;
    } else if (layout === '16') {
        baseSize = 20;
    }

    let sizeFactor = 1.0;
    if (len > 8) {
        sizeFactor = 0.8;
    } else if (len > 10) {
        sizeFactor = 0.65;
    }

    const finalSize = Math.round(baseSize * sizeFactor);
    return {
        fontSize: `${finalSize}px`,
        fontFamily: 'var(--font-anton), Anton, Impact, sans-serif',
        fontWeight: 'normal',
        lineHeight: '1',
        color: '#000000',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        WebkitTextStroke: (layout === '1' || layout === '2_landscape' || layout === '3_landscape' || layout === '2_portrait' || layout === '2' || layout === '4' || layout === '6') ? '1.8px #ffffff' : '1.2px #ffffff',
        paintOrder: 'stroke fill',
        textShadow: '0px 0px 6px #ffffff, 0px 0px 6px #ffffff, 0px 0px 6px #ffffff'
    };
};

const getPosterHeaderFontSize = (text, idx, totalLines, style, isLandscape, sizeLevel = 'extra_large') => {
    const len = (text || '').length;
    const isCondensed = style === 'modern_bebas' || style === 'anton' || style === 'modern_oswald';
    const isScript = style === 'headline' || (style === 'vintage_headline' && idx === 1);

    let baseSize;
    if (totalLines === 1) {
        if (isCondensed) {
            baseSize = len <= 8 ? 76 : (len <= 14 ? 64 : (len <= 20 ? 52 : 40));
        } else if (isScript) {
            baseSize = len <= 8 ? 72 : (len <= 14 ? 60 : (len <= 20 ? 48 : 38));
        } else {
            baseSize = len <= 8 ? 68 : (len <= 14 ? 56 : (len <= 20 ? 44 : 34));
        }
    } else if (totalLines === 2) {
        if (isCondensed) {
            baseSize = len <= 8 ? 62 : (len <= 14 ? 52 : (len <= 20 ? 42 : 32));
        } else if (isScript) {
            baseSize = len <= 8 ? 64 : (len <= 14 ? 54 : (len <= 20 ? 44 : 34));
        } else {
            baseSize = len <= 8 ? 56 : (len <= 14 ? 46 : (len <= 20 ? 38 : 30));
        }
    } else {
        const lineFactor = Math.max(0.6, 2 / totalLines);
        if (isCondensed) {
            baseSize = Math.round((len <= 8 ? 52 : (len <= 14 ? 42 : (len <= 20 ? 34 : 26))) * lineFactor);
        } else {
            baseSize = Math.round((len <= 8 ? 46 : (len <= 14 ? 38 : (len <= 20 ? 30 : 24))) * lineFactor);
        }
    }

    let multiplier = 1.0;
    if (sizeLevel === 'huge') multiplier = 1.18;
    else if (sizeLevel === 'large') multiplier = 0.88;
    else if (sizeLevel === 'normal') multiplier = 0.75;

    let finalSize = Math.round(baseSize * multiplier);

    if (isLandscape) {
        finalSize = Math.round(finalSize * 0.88);
    }

    return `${finalSize}px`;
};

const getOrdinalSuffix = (n) => {
    const s = ["TH", "ST", "ND", "RD"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const formatOfferValidity = (startDate, endDate) => {
    if (!startDate) return '';
    const start = new Date(startDate);
    const end = endDate ? new Date(endDate) : new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
    
    const monthNames = [
        "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
        "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"
    ];
    
    const startDay = getOrdinalSuffix(start.getDate());
    const endDay = getOrdinalSuffix(end.getDate());
    const startMonth = monthNames[start.getMonth()];
    const endMonth = monthNames[end.getMonth()];
    const startYear = start.getFullYear();
    const endYear = end.getFullYear();

    if (start.toDateString() === end.toDateString()) {
        return `OFFER VALIDITY: ${startDay} ${startMonth}`;
    } else if (startMonth === endMonth && startYear === endYear) {
        return `OFFER VALIDITY: ${startDay} TO ${endDay} ${endMonth}`;
    } else if (startYear === endYear) {
        return `OFFER VALIDITY: ${startDay} ${startMonth} TO ${endDay} ${endMonth}`;
    } else {
        return `OFFER VALIDITY: ${startDay} ${startMonth} ${startYear} TO ${endDay} ${endMonth} ${endYear}`;
    }
};

const toDateInputString = (date) => {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
};

const getDefaultOfferValidity = () => {
    const today = new Date();
    const nextWeek = new Date();
    nextWeek.setDate(today.getDate() + 6);
    return formatOfferValidity(today, nextWeek);
};

const getUnitFontSize = (layout) => {
    if (layout === '1') return '24px';
    if (layout === '2_landscape') return '20px';
    if (layout === '3_landscape') return '14px';
    if (layout === '2_portrait' || layout === '2') return '16px';
    if (layout === '4') return '18px';
    if (layout === '6') return '14px';
    if (layout === '8') return '12px';
    if (layout === '12') return '10px';
    return '8px';
};

const getBrandFontSize = (layout) => {
    if (layout === '1') return '18px';
    if (layout === '2_landscape') return '16px';
    if (layout === '3_landscape') return '11px';
    if (layout === '2_portrait' || layout === '2') return '13px';
    if (layout === '4') return '14px';
    if (layout === '6') return '11px';
    if (layout === '8') return '10px';
    if (layout === '12') return '8px';
    return '7px';
};

const getMrpFontSize = (layout) => {
    if (layout === '1') return '22px';
    if (layout === '2_landscape') return '20px';
    if (layout === '3_landscape') return '14px';
    if (layout === '2_portrait' || layout === '2') return '16px';
    if (layout === '4') return '18px';
    if (layout === '6') return '14px';
    if (layout === '8') return '12px';
    if (layout === '12') return '10px';
    return '8px';
};

const getDiscountFontSize = (layout, isLandscape = false) => {
    if (layout === '1') return isLandscape ? '18px' : '20px';
    if (layout === '2_landscape' || (layout === '2' && isLandscape)) return '18px';
    if (layout === '3_landscape' || (layout === '3' && isLandscape)) return '13px';
    if (layout === '2_portrait' || layout === '2') return isLandscape ? '16px' : '15px';
    if (layout === '4') return isLandscape ? '13px' : '16px';
    if (layout === '6') return isLandscape ? '11px' : '13px';
    if (layout === '8') return isLandscape ? '10px' : '11px';
    if (layout === '12') return isLandscape ? '8.5px' : '9px';
    return '8px';
};

const getPosterBadgeStyle = (layout, isLandscape = false) => {
    let size = isLandscape ? 78 : 90;
    let rupeeSize = isLandscape ? 13 : 15;
    let integerSize = isLandscape ? 38 : 44;
    let decimalSize = isLandscape ? 16 : 18;
    let rightOffset = '8%';
    let topOffset = '35%';

    if (layout === '1') {
        size = isLandscape ? 150 : 190;
        rupeeSize = isLandscape ? 26 : 32;
        integerSize = isLandscape ? 76 : 94;
        decimalSize = isLandscape ? 30 : 38;
        rightOffset = '10%';
        topOffset = '30%';
    } else if (layout === '2_landscape' || (layout === '2' && isLandscape)) {
        size = 140;
        rupeeSize = 22;
        integerSize = 68;
        decimalSize = 26;
        rightOffset = '8%';
        topOffset = '28%';
    } else if (layout === '3_landscape' || (layout === '3' && isLandscape)) {
        size = 105;
        rupeeSize = 17;
        integerSize = 50;
        decimalSize = 20;
        rightOffset = '6%';
        topOffset = '28%';
    } else if (layout === '2_portrait' || layout === '2') {
        size = 125;
        rupeeSize = 20;
        integerSize = 60;
        decimalSize = 24;
        rightOffset = '8%';
        topOffset = '35%';
    } else if (layout === '4') {
        size = isLandscape ? 105 : 135;
        rupeeSize = isLandscape ? 17 : 22;
        integerSize = isLandscape ? 50 : 64;
        decimalSize = isLandscape ? 20 : 26;
        rightOffset = isLandscape ? '8%' : '12%';
        topOffset = '35%';
    } else if (layout === '6') {
        size = isLandscape ? 92 : 110;
        rupeeSize = isLandscape ? 15 : 18;
        integerSize = isLandscape ? 44 : 52;
        decimalSize = isLandscape ? 18 : 22;
        rightOffset = isLandscape ? '7%' : '10%';
        topOffset = '35%';
    } else if (layout === '8') {
        size = isLandscape ? 78 : 90;
        rupeeSize = isLandscape ? 13 : 15;
        integerSize = isLandscape ? 38 : 44;
        decimalSize = isLandscape ? 16 : 18;
        rightOffset = isLandscape ? '6%' : '8%';
        topOffset = '35%';
    } else if (layout === '12') {
        size = isLandscape ? 60 : 72;
        rupeeSize = isLandscape ? 10 : 12;
        integerSize = isLandscape ? 28 : 34;
        decimalSize = isLandscape ? 12 : 14;
        rightOffset = isLandscape ? '5%' : '6%';
        topOffset = '35%';
    } else if (layout === '16') {
        size = 52;
        rupeeSize = 9;
        integerSize = 24;
        decimalSize = 10;
        rightOffset = '5%';
        topOffset = '35%';
    }

    return { size, rupeeSize, integerSize, decimalSize, rightOffset, topOffset };
};

const getPosterCols = (layout, isLandscape) => {
    if (isLandscape) {
        if (layout === '1') return 1;
        if (layout === '2' || layout === '2_landscape') return 2;
        if (layout === '3' || layout === '3_landscape') return 3;
        if (layout === '4') return 2;
        if (layout === '6') return 3;
        if (layout === '8') return 4;
        if (layout === '12') return 4;
        if (layout === '16') return 4;
        return 3;
    } else {
        if (layout === '1' || layout === '2_portrait' || layout === '2') return 1;
        if (layout === '12') return 3;
        if (layout === '16') return 4;
        return 2; // 4, 6, 8
    }
};

const getPosterGridColsClass = (layout, isLandscape) => {
    if (isLandscape) {
        if (layout === '1') return 'grid-cols-1';
        if (layout === '2' || layout === '2_landscape') return 'grid-cols-2';
        if (layout === '3' || layout === '3_landscape') return 'grid-cols-3';
        if (layout === '4') return 'grid-cols-2';
        if (layout === '6') return 'grid-cols-3';
        if (layout === '8') return 'grid-cols-4';
        if (layout === '12') return 'grid-cols-4';
        if (layout === '16') return 'grid-cols-4';
        return 'grid-cols-3';
    } else {
        if (layout === '1' || layout === '2_portrait' || layout === '2') return 'grid-cols-1';
        if (layout === '12') return 'grid-cols-3';
        if (layout === '16') return 'grid-cols-4';
        return 'grid-cols-2'; // 4, 6, 8
    }
};

const getNormalPosterLogoHeight = (layout) => {
    if (layout === '1') return '70px';
    if (layout === '2_landscape' || layout === '2') return '56px';
    if (layout === '3_landscape' || layout === '3') return '46px';
    if (layout === '4') return '42px';
    if (layout === '6') return '32px';
    if (layout === '8') return '26px';
    if (layout === '12') return '21px';
    return '18px';
};

const getNormalPosterBadgeFontSize = (layout) => {
    if (layout === '1') return '30px';
    if (layout === '2_landscape' || layout === '2') return '24px';
    if (layout === '3_landscape' || layout === '3') return '19px';
    if (layout === '4') return '17px';
    if (layout === '6') return '14px';
    if (layout === '8') return '12px';
    if (layout === '12') return '10.5px';
    return '9px';
};

const getNormalPosterCardLayout = (layout) => {
    if (layout === '12' || layout === '16') {
        return { imgWidth: 'w-[36%]', detailWidth: 'w-[64%]', padding: 'p-1 px-1.5' };
    }
    if (layout === '8') {
        return { imgWidth: 'w-[38%]', detailWidth: 'w-[62%]', padding: 'p-1.5 px-2' };
    }
    if (layout === '6') {
        return { imgWidth: 'w-[40%]', detailWidth: 'w-[60%]', padding: 'p-2' };
    }
    if (layout === '4') {
        return { imgWidth: 'w-[42%]', detailWidth: 'w-[58%]', padding: 'p-3' };
    }
    return { imgWidth: 'w-[44%]', detailWidth: 'w-[56%]', padding: 'p-4' };
};

const getNormalPosterTitleStyle = (name, layout) => {
    const len = (name || '').length;
    let baseSize = 38; // Default for 4-grid (2x2)
    if (layout === '1') baseSize = 72;
    else if (layout === '2_landscape' || layout === '2') baseSize = 52;
    else if (layout === '3_landscape' || layout === '3') baseSize = 42;
    else if (layout === '4') baseSize = 38;
    else if (layout === '6') baseSize = 28;
    else if (layout === '8') baseSize = 22;
    else if (layout === '12') baseSize = 17;
    else if (layout === '16') baseSize = 14;

    let sizeFactor = 1.0;
    if (len > 32) sizeFactor = 0.68;
    else if (len > 22) sizeFactor = 0.80;
    else if (len > 15) sizeFactor = 0.90;

    const finalSize = Math.round(baseSize * sizeFactor);
    return {
        fontSize: `${finalSize}px`,
        fontFamily: "'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        fontWeight: 900,
        lineHeight: '1.08',
        color: '#000000',
        textTransform: 'uppercase',
        textAlign: 'center',
        wordBreak: 'break-word',
    };
};

const getNormalPosterPriceFontSize = (price, layout) => {
    const text = `${Number(price || 0).toFixed(2)}`;
    const len = text.length;
    let baseSize = 58; // Default for 4-grid (2x2)
    if (layout === '1') baseSize = 104;
    else if (layout === '2_landscape' || layout === '2') baseSize = 78;
    else if (layout === '3_landscape' || layout === '3') baseSize = 64;
    else if (layout === '4') baseSize = 58;
    else if (layout === '6') baseSize = 40;
    else if (layout === '8') baseSize = 32;
    else if (layout === '12') baseSize = 24;
    else if (layout === '16') baseSize = 19;

    let sizeFactor = 1.0;
    if (len >= 8) sizeFactor = 0.74;
    else if (len >= 7) sizeFactor = 0.82;
    else if (len >= 6) sizeFactor = 0.90; // e.g. 100.00, 139.00

    return `${Math.round(baseSize * sizeFactor)}px`;
};

const getNormalPosterUnitFontSize = (layout, unit = '') => {
    const uLen = (unit || '').length;
    let baseSize = 32;
    if (layout === '1') baseSize = 54;
    else if (layout === '2_landscape' || layout === '2') baseSize = 42;
    else if (layout === '3_landscape' || layout === '3') baseSize = 34;
    else if (layout === '4') baseSize = 30;
    else if (layout === '6') baseSize = 22;
    else if (layout === '8') baseSize = 17;
    else if (layout === '12') baseSize = 12.5;
    else if (layout === '16') baseSize = 10;

    let sizeFactor = 1.0;
    if (uLen > 6) sizeFactor = 0.82;
    else if (uLen > 4) sizeFactor = 0.90;

    return `${Math.round(baseSize * sizeFactor)}px`;
};

export default function PrintOffersPage() {
    const { categories } = useCategories();
    const [products, setProducts] = useState([]);
    const [normalProducts, setNormalProducts] = useState([]);
    const [allCatalogProducts, setAllCatalogProducts] = useState([]);
    const originalCatalogRef = useRef({ products: [], normalProducts: [], allCatalogProducts: [] });
    const excelFileInputRef = useRef(null);
    const [excelUploadResult, setExcelUploadResult] = useState(null);
    const [showExcelDetails, setShowExcelDetails] = useState(false);
    const [savingExcelToDb, setSavingExcelToDb] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [layout, setLayout] = useState('portrait_12'); // 'portrait_12' (default 3x4 A4) | 'portrait' | 'landscape_1' | 'landscape_2' | 'landscape_3' | 'landscape_4' | 'landscape_6' | 'landscape_12' | 'landscape'
    const [saving, setSaving] = useState(false);
    const [savingProgress, setSavingProgress] = useState('');

    // Poster Mode States
    const [printMode, setPrintMode] = useState('sheet'); // 'sheet' | 'poster' | 'normal_poster'
    const [posterOrientation, setPosterOrientation] = useState('portrait'); // 'portrait' | 'landscape'
    const [posterLayout, setPosterLayout] = useState('6'); // '4' | '6' | '8'
    const [selectedProductIds, setSelectedProductIds] = useState(new Set());
    const [bannerImage, setBannerImage] = useState(null);
    const [textBannerBgImage, setTextBannerBgImage] = useState(null);
    const [bannerType, setBannerType] = useState('text'); // 'text' | 'image'
    const [posterTitle, setPosterTitle] = useState('SMILE\nHYPERMARKET');
    const [headerStyle, setHeaderStyle] = useState('vintage_headline');
    const [headerFontSize, setHeaderFontSize] = useState('extra_large'); // 'extra_large' | 'huge' | 'large' | 'normal'
    const [headerColorTheme, setHeaderColorTheme] = useState('brand'); // 'brand' | 'black_white' | 'solid_black' | 'solid_white' | 'black_gold' | 'red_yellow' | 'blue_indigo' | 'solid_red'
    const [posterSubtitle, setPosterSubtitle] = useState(() => getDefaultOfferValidity());
    const [validityStartDate, setValidityStartDate] = useState(() => toDateInputString(new Date()));
    const [validityEndDate, setValidityEndDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() + 6);
        return toDateInputString(d);
    });
    const [logoImage, setLogoImage] = useState(null);
    const [logoLocationText, setLogoLocationText] = useState('KAKKAD');
    const [decorImage, setDecorImage] = useState(null);
    const [showProductImages, setShowProductImages] = useState(true);
    const [showBadges, setShowBadges] = useState(true);
    const [showMrp, setShowMrp] = useState(true);
    const [showSelectedOnly, setShowSelectedOnly] = useState(true);
    const [isSheetPickerOpen, setIsSheetPickerOpen] = useState(true);

    // Mobile-First Studio & Print Controls
    const [activeControlTab, setActiveControlTab] = useState('products'); // 'products' | 'design' | 'excel'
    const [fitPreviewToScreen, setFitPreviewToScreen] = useState(true);
    const [previewScale, setPreviewScale] = useState(1);
    const [rotateLandscapeForPortraitPrint, setRotateLandscapeForPortraitPrint] = useState(false);
    const previewViewportRef = useRef(null);

    // Saved Selections States
    const [savedSelections, setSavedSelections] = useState([]);
    const [activePresetId, setActivePresetId] = useState('');
    const [savingPresetModal, setSavingPresetModal] = useState(false);
    const [presetNameInput, setPresetNameInput] = useState('');

    // Quick Edit Modal States
    const [editingHeaderModal, setEditingHeaderModal] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);
    const [editName, setEditName] = useState('');
    const [editUnit, setEditUnit] = useState('');
    const [editMrp, setEditMrp] = useState('');
    const [editPrice, setEditPrice] = useState('');
    const [editOfferPrice, setEditOfferPrice] = useState('');
    const [editImage, setEditImage] = useState('');
    const [saveToDb, setSaveToDb] = useState(true);
    const [savingPrice, setSavingPrice] = useState(false);
    const [deletingProduct, setDeletingProduct] = useState(false);

    // Create New Product from Unmatched Excel Item Modal States
    const [creatingFromUnmatched, setCreatingFromUnmatched] = useState(null);
    const [newProdName, setNewProdName] = useState('');
    const [newProdPrice, setNewProdPrice] = useState('');
    const [newProdMrp, setNewProdMrp] = useState('');
    const [newProdOfferPrice, setNewProdOfferPrice] = useState('');
    const [newProdUnit, setNewProdUnit] = useState('1 KG');
    const [newProdStock, setNewProdStock] = useState('');
    const [newProdBrand, setNewProdBrand] = useState('');
    const [newProdImage, setNewProdImage] = useState('');
    const [newProdDescription, setNewProdDescription] = useState('');
    const [newProdCategories, setNewProdCategories] = useState([]);
    const [creatingProduct, setCreatingProduct] = useState(false);

    const readImageFileAsDataUrl = (file, onLoad) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => onLoad(event.target.result);
        reader.readAsDataURL(file);
    };

    const handleOpenCreateFromUnmatched = (item, unmatchedIdx) => {
        const prefillName = item.excelName && item.excelName !== '(Blank)' ? item.excelName : '';
        const prefillPrice = item.price !== null && item.price !== undefined ? String(item.price) : '';
        const prefillMrp = item.mrp !== null && item.mrp !== undefined ? String(item.mrp) : '';
        setCreatingFromUnmatched({ ...item, unmatchedIdx });
        setNewProdName(prefillName);
        setNewProdPrice(prefillPrice);
        setNewProdOfferPrice(printMode === 'poster' ? prefillPrice : '');
        setNewProdMrp(prefillMrp);
        setNewProdUnit('1 KG');
        setNewProdStock('');
        setNewProdBrand('');
        setNewProdImage('');
        setNewProdDescription('');
        setNewProdCategories(printMode === 'poster' ? ['Offer'] : []);
    };

    const toggleNewProdCategory = (categoryValue) => {
        setNewProdCategories(prev =>
            prev.includes(categoryValue)
                ? prev.filter(c => c !== categoryValue)
                : [...prev, categoryValue]
        );
    };

    const handleCreateProductFromUnmatched = async (e) => {
        e.preventDefault();
        if (!creatingFromUnmatched) return;

        const trimmedName = newProdName.trim();
        if (!trimmedName) {
            alert('Please enter a product name.');
            return;
        }

        const parsedPrice = newProdPrice !== '' ? parseFloat(newProdPrice) : NaN;
        const parsedOfferPrice = newProdOfferPrice !== '' ? parseFloat(newProdOfferPrice) : NaN;
        const hasValidPrice = !isNaN(parsedPrice) && parsedPrice > 0;
        const hasValidOfferPrice = !isNaN(parsedOfferPrice) && parsedOfferPrice > 0;

        if (!hasValidPrice && !hasValidOfferPrice) {
            alert('Please enter a valid positive price.');
            return;
        }

        const finalPrice = hasValidPrice ? parsedPrice : parsedOfferPrice;
        const parsedMrp = newProdMrp !== '' && !isNaN(parseFloat(newProdMrp)) && parseFloat(newProdMrp) > 0
            ? parseFloat(newProdMrp)
            : 0;
        const finalOfferPrice = hasValidOfferPrice ? parsedOfferPrice : null;

        let finalCategories = [...newProdCategories];
        if (finalOfferPrice && !finalCategories.includes('Offer')) {
            finalCategories.push('Offer');
        }

        const convertedImage = newProdImage.startsWith('data:image')
            ? newProdImage
            : getDirectDriveLink(newProdImage.trim());
        const dbImage = convertedImage.startsWith('data:image') && convertedImage.length >= 800000
            ? ''
            : convertedImage;

        setCreatingProduct(true);
        try {
            const productPayload = {
                name: trimmedName.toUpperCase(),
                price: finalPrice,
                mrp: parsedMrp,
                unit: newProdUnit.trim() || '1 KG',
                stock: newProdStock !== '' ? (parseInt(newProdStock, 10) || 0) : 0,
                description: newProdDescription.trim(),
                image: dbImage,
                categories: finalCategories,
                category: finalCategories.length > 0 ? finalCategories[0] : '',
                subcategory: '',
                offerPrice: finalOfferPrice,
                offerStart: null,
                offerEnd: null,
                barcode: '',
                brand: newProdBrand.trim(),
                reorderLevel: 5,
                location: '',
                dietary: 'None',
                expiryDate: null,
                batchNumber: '',
                isPublished: true,
            };

            const docRef = await addDoc(collection(db, 'products'), productPayload);
            const createdProduct = {
                id: docRef.id,
                ...productPayload,
                image: convertedImage,
            };

            const posterDisplayProduct = (printMode === 'poster' && !createdProduct.offerPrice)
                ? { ...createdProduct, offerPrice: finalPrice }
                : createdProduct;

            const appendAndSort = (list, item) =>
                [...list, item].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

            setAllCatalogProducts(prev => appendAndSort(prev, createdProduct));
            setNormalProducts(prev => appendAndSort(prev, createdProduct));
            if (finalOfferPrice || printMode === 'poster') {
                setProducts(prev => appendAndSort(prev, posterDisplayProduct));
            }

            originalCatalogRef.current = {
                allCatalogProducts: appendAndSort(originalCatalogRef.current.allCatalogProducts, createdProduct),
                normalProducts: appendAndSort(originalCatalogRef.current.normalProducts, createdProduct),
                products: finalOfferPrice
                    ? appendAndSort(originalCatalogRef.current.products, createdProduct)
                    : originalCatalogRef.current.products,
            };

            const newMatchedEntry = {
                productId: createdProduct.id,
                excelName: creatingFromUnmatched.excelName,
                productName: createdProduct.name,
                unit: createdProduct.unit,
                oldPrice: finalPrice,
                oldOfferPrice: finalOfferPrice,
                oldMrp: parsedMrp > 0 ? parsedMrp : null,
                newPrice: (printMode === 'poster' && finalOfferPrice) ? finalOfferPrice : finalPrice,
                newMrp: parsedMrp > 0 ? parsedMrp : null,
                rowNumber: creatingFromUnmatched.rowNumber,
            };

            setExcelUploadResult(prev => {
                if (!prev) return prev;
                const nextUnmatched = prev.unmatched.filter((_, idx) => idx !== creatingFromUnmatched.unmatchedIdx);
                const nextMatched = [...prev.matched, newMatchedEntry].sort(
                    (a, b) => (a.rowNumber || 0) - (b.rowNumber || 0)
                );
                const nextOrderMap = new Map(nextMatched.map((m, idx) => [m.productId, idx]));
                return {
                    ...prev,
                    matched: nextMatched,
                    unmatched: nextUnmatched,
                    orderMap: nextOrderMap,
                };
            });

            setSelectedProductIds(prev => {
                const next = new Set(prev);
                if (printMode === 'sheet') {
                    next.add(createdProduct.id);
                } else {
                    const limit = parseInt(posterLayout) || 6;
                    if (next.size < limit) {
                        next.add(createdProduct.id);
                    }
                }
                return next;
            });
            if (printMode === 'sheet') {
                setShowSelectedOnly(true);
            }

            setCreatingFromUnmatched(null);
        } catch (error) {
            console.error('Error creating product from unmatched Excel item:', error);
            alert('Failed to create product. Please try again.');
        } finally {
            setCreatingProduct(false);
        }
    };

    const handleOpenEditModal = (e, product) => {
        if (!product || product.isPlaceholder) return;
        e.stopPropagation();
        setEditingProduct(product);
        setEditName(product.name || '');
        setEditUnit(product.unit || '1 KG');
        setEditMrp(product.mrp !== undefined && product.mrp !== null && parseFloat(product.mrp) > 0 ? String(product.mrp) : '');
        setEditPrice(product.price !== undefined && product.price !== null ? String(product.price) : '');
        setEditOfferPrice(product.offerPrice !== undefined && product.offerPrice !== null ? String(product.offerPrice) : '');
        setEditImage(product.image || '');
        setSaveToDb(true);
    };

    const handleEditImageUpload = (e) => {
        readImageFileAsDataUrl(e.target.files?.[0], setEditImage);
    };

    const handleEditImageUrlChange = (e) => {
        const url = e.target.value;
        const converted = getDirectDriveLink(url);
        setEditImage(converted);
    };

    const handleSavePriceEdit = async () => {
        if (!editingProduct) return;

        const newName = editName.trim() || editingProduct.name;
        const newUnit = editUnit.trim() || '1 KG';
        const parsedMrp = editMrp !== '' ? parseFloat(editMrp) : '';
        const validMrp = parsedMrp !== '' && !isNaN(parsedMrp) && parsedMrp > 0 ? parsedMrp : '';
        const newPrice = editPrice !== '' && !isNaN(parseFloat(editPrice)) ? parseFloat(editPrice) : '';
        const newOfferPrice = editOfferPrice !== '' && !isNaN(parseFloat(editOfferPrice)) ? parseFloat(editOfferPrice) : '';
        const newImage = editImage;

        setSavingPrice(true);
        try {
            const updateFn = (list) => list.map(p => {
                if (p.id === editingProduct.id) {
                    return {
                        ...p,
                        name: newName,
                        unit: newUnit,
                        mrp: validMrp,
                        price: newPrice,
                        offerPrice: newOfferPrice,
                        image: newImage
                    };
                }
                return p;
            });

            setNormalProducts(prev => updateFn(prev));
            setProducts(prev => updateFn(prev));
            setAllCatalogProducts(prev => updateFn(prev));
            originalCatalogRef.current = {
                products: updateFn(originalCatalogRef.current.products),
                normalProducts: updateFn(originalCatalogRef.current.normalProducts),
                allCatalogProducts: updateFn(originalCatalogRef.current.allCatalogProducts),
            };

            if (saveToDb && editingProduct.id && !editingProduct.id.startsWith('placeholder')) {
                const productRef = doc(db, "products", editingProduct.id);
                const updateData = {};
                if (newName) updateData.name = newName;
                if (newUnit) updateData.unit = newUnit;

                // Permanent MRP update or complete removal:
                // If MRP has a valid positive value, keep that changed value permanently.
                // If completely removed or 0, delete the field permanently from Firestore.
                if (validMrp !== '') {
                    updateData.mrp = validMrp;
                } else {
                    updateData.mrp = deleteField();
                }

                if (newPrice !== '') {
                    updateData.price = newPrice;
                }

                if (newOfferPrice !== '' && newOfferPrice > 0) {
                    updateData.offerPrice = newOfferPrice;
                } else if (editOfferPrice === '' || newOfferPrice === 0) {
                    updateData.offerPrice = deleteField();
                }

                if (newImage && newImage.startsWith('data:image')) {
                    if (newImage.length < 800000) {
                        updateData.image = newImage;
                    }
                } else if (newImage) {
                    updateData.image = newImage;
                } else {
                    updateData.image = '';
                }

                await updateDoc(productRef, updateData);
            }

            setEditingProduct(null);
        } catch (error) {
            console.error("Error updating product details:", error);
            alert("Failed to update product details. Please try again.");
        } finally {
            setSavingPrice(false);
        }
    };

    const handleDeleteProductFromDb = async () => {
        if (!editingProduct) return;

        const confirmDelete = window.confirm(`Are you sure you want to permanently delete "${editingProduct.name}" from the database? This cannot be undone.`);
        if (!confirmDelete) return;

        setDeletingProduct(true);
        try {
            if (editingProduct.id && !editingProduct.id.startsWith('placeholder')) {
                const productRef = doc(db, "products", editingProduct.id);
                await deleteDoc(productRef);
            }

            // Remove deleted product from active lists and selection set
            setNormalProducts(prev => prev.filter(p => p.id !== editingProduct.id));
            setProducts(prev => prev.filter(p => p.id !== editingProduct.id));
            setAllCatalogProducts(prev => prev.filter(p => p.id !== editingProduct.id));
            originalCatalogRef.current = {
                products: originalCatalogRef.current.products.filter(p => p.id !== editingProduct.id),
                normalProducts: originalCatalogRef.current.normalProducts.filter(p => p.id !== editingProduct.id),
                allCatalogProducts: originalCatalogRef.current.allCatalogProducts.filter(p => p.id !== editingProduct.id),
            };
            setSelectedProductIds(prev => {
                const next = new Set(prev);
                next.delete(editingProduct.id);
                return next;
            });

            setEditingProduct(null);
        } catch (error) {
            console.error("Error deleting product:", error);
            alert("Failed to delete product from database. Please try again.");
        } finally {
            setDeletingProduct(false);
        }
    };

    // Load custom configuration defaults from localStorage on mount
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const savedLogo = localStorage.getItem('dichoose_poster_logo');
            if (savedLogo) {
                setLogoImage(savedLogo);
            }
            const savedDecor = localStorage.getItem('dichoose_poster_decor');
            if (savedDecor) {
                setDecorImage(savedDecor);
            }
            const savedLogoLocation = localStorage.getItem('dichoose_poster_logo_location');
            if (savedLogoLocation) {
                setLogoLocationText(savedLogoLocation);
            }
            const savedPresetList = localStorage.getItem('dichoose_poster_saved_selections');
            if (savedPresetList) {
                try {
                    setSavedSelections(JSON.parse(savedPresetList));
                } catch (e) {
                    console.error('Failed to parse saved selections:', e);
                }
            }
        }
    }, []);

    const handleValidityDatesChange = (newStart, newEnd) => {
        setValidityStartDate(newStart);
        setValidityEndDate(newEnd);
        if (newStart && newEnd) {
            setPosterSubtitle(formatOfferValidity(newStart, newEnd));
        }
    };

    const applyDatePreset = (days) => {
        const start = new Date();
        const end = new Date();
        end.setDate(start.getDate() + days);
        const sStr = toDateInputString(start);
        const eStr = toDateInputString(end);
        setValidityStartDate(sStr);
        setValidityEndDate(eStr);
        setPosterSubtitle(formatOfferValidity(start, end));
    };

    const handleLogoUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const dataUrl = event.target.result;
                setLogoImage(dataUrl);
                localStorage.setItem('dichoose_poster_logo', dataUrl);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleRemoveLogo = () => {
        setLogoImage(null);
        localStorage.removeItem('dichoose_poster_logo');
    };

    const handleLogoLocationChange = (e) => {
        const val = e.target.value;
        setLogoLocationText(val);
        localStorage.setItem('dichoose_poster_logo_location', val);
    };

    const handleDecorUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const dataUrl = event.target.result;
                setDecorImage(dataUrl);
                localStorage.setItem('dichoose_poster_decor', dataUrl);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleDeleteDecor = () => {
        setDecorImage('none');
        localStorage.setItem('dichoose_poster_decor', 'none');
    };

    const handleResetToDefaultDecor = () => {
        setDecorImage(null);
        localStorage.removeItem('dichoose_poster_decor');
    };

    // Saved Selections Handlers
    const handleOpenSaveModal = () => {
        if (selectedProductIds.size === 0) {
            alert('Please select at least one product before saving a selection.');
            return;
        }
        const defaultName = printMode === 'sheet'
            ? `tags_${savedSelections.length + 1}`
            : `selection_${savedSelections.length + 1}`;
        setPresetNameInput(defaultName);
        setSavingPresetModal(true);
    };

    const handleSaveCurrentSelection = (e) => {
        e.preventDefault();
        const defaultName = printMode === 'sheet'
            ? `tags_${savedSelections.length + 1}`
            : `selection_${savedSelections.length + 1}`;
        const finalName = presetNameInput.trim() || defaultName;
        
        const newPreset = {
            id: `sel_${Date.now()}`,
            name: finalName,
            mode: printMode,
            layout: printMode === 'sheet' ? layout : undefined,
            posterLayout: printMode !== 'sheet' ? posterLayout : undefined,
            productIds: Array.from(selectedProductIds),
            createdAt: new Date().toISOString()
        };

        const updated = [newPreset, ...savedSelections];
        setSavedSelections(updated);
        if (typeof window !== 'undefined') {
            localStorage.setItem('dichoose_poster_saved_selections', JSON.stringify(updated));
        }
        setActivePresetId(newPreset.id);
        setSavingPresetModal(false);
    };

    const handleSelectPreset = (presetId) => {
        setActivePresetId(presetId);
        if (!presetId) return;

        const preset = savedSelections.find(s => s.id === presetId);
        if (preset) {
            if (preset.mode) {
                setPrintMode(preset.mode);
            }
            if (preset.mode === 'sheet' && preset.layout) {
                setLayout(preset.layout);
            } else if (preset.posterLayout) {
                setPosterLayout(preset.posterLayout);
            }
            setSelectedProductIds(new Set(preset.productIds || []));
            if (preset.mode === 'sheet') {
                setShowSelectedOnly(true);
            }
        }
    };

    const handleDeletePreset = (e, presetId) => {
        e.stopPropagation();
        if (!confirm('Are you sure you want to delete this saved selection?')) return;

        const updated = savedSelections.filter(s => s.id !== presetId);
        setSavedSelections(updated);
        if (typeof window !== 'undefined') {
            localStorage.setItem('dichoose_poster_saved_selections', JSON.stringify(updated));
        }
        if (activePresetId === presetId) {
            setActivePresetId('');
        }
    };

    useEffect(() => {
        const fetchOfferProducts = async () => {
            try {
                const querySnapshot = await getDocs(collection(db, "products"));
                const allProducts = querySnapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }));

                const now = new Date();

                // Filter logic for active offers:
                // 1. Must have offerPrice
                // 2. Offer must not be expired (if dates are set)
                // 3. Name must not be empty
                const activeOffers = allProducts.filter(product => {
                    const hasValidName = product.name && product.name.trim() !== '';
                    if (!hasValidName) return false;

                    const hasOfferPrice = product.offerPrice && parseFloat(product.offerPrice) > 0;
                    if (!hasOfferPrice) return false;

                    const offerStart = product.offerStart ? new Date(product.offerStart) : null;
                    const offerEnd = product.offerEnd ? new Date(product.offerEnd) : null;

                    const isStarted = !offerStart || now >= offerStart;
                    const isEnded = offerEnd && now > offerEnd;

                    return isStarted && !isEnded;
                });

                // Sort alphabetically
                activeOffers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

                // Filter logic for normal products (all products with valid name and price/mrp):
                const normalProds = allProducts.filter(product => {
                    const hasValidName = product.name && product.name.trim() !== '';
                    if (!hasValidName) return false;
                    const hasPrice = (product.price && parseFloat(product.price) > 0) || (product.mrp && parseFloat(product.mrp) > 0);
                    return hasPrice;
                });
                normalProds.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

                const allNamedProducts = allProducts
                    .filter(product => product.name && product.name.trim() !== '')
                    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

                setProducts(activeOffers);
                setNormalProducts(normalProds);
                setAllCatalogProducts(allNamedProducts);
                originalCatalogRef.current = {
                    products: activeOffers,
                    normalProducts: normalProds,
                    allCatalogProducts: allNamedProducts,
                };

                // Auto select first items for poster mode
                if (activeOffers.length > 0) {
                    const initialIds = new Set(activeOffers.slice(0, 6).map(p => p.id));
                    setSelectedProductIds(initialIds);
                }
            } catch (error) {
                console.error("Error fetching products:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchOfferProducts();
    }, []);

    const getSheetItemsPerPage = (layoutName) => {
        return SHEET_LAYOUT_MAP[layoutName]?.itemsPerPage ?? 12;
    };

    const sheetItemsPerPage = getSheetItemsPerPage(layout);

    const autoSelectSheetProducts = () => {
        const count = getSheetItemsPerPage(layout);
        const pool = normalProducts.length > 0 ? normalProducts : products;
        const nextIds = new Set(pool.slice(0, count).map(p => p.id));
        setSelectedProductIds(nextIds);
        setShowSelectedOnly(true);
    };

    const selectVisibleSheetProducts = () => {
        const idsToAdd = selectableProducts.map(p => p.id);
        setSelectedProductIds(prev => {
            const next = new Set(prev);
            idsToAdd.forEach(id => next.add(id));
            return next;
        });
        setShowSelectedOnly(true);
    };

    // Handle switching print mode
    const handleModeChange = (newMode) => {
        setPrintMode(newMode);
        setSearchTerm('');

        if (excelUploadResult?.matched?.length > 0) {
            const matchedIds = excelUploadResult.matched.map(m => m.productId);
            applyExcelOverridesToCatalog(excelUploadResult.matched, newMode);
            if (newMode === 'sheet') {
                setSelectedProductIds(new Set(matchedIds));
                setShowSelectedOnly(true);
                return;
            }
            let targetLayout = posterLayout;
            if (newMode === 'normal_poster') {
                targetLayout = (posterLayout === '4' || posterLayout === '6' || posterLayout === '8' || posterLayout === '12') ? posterLayout : '6';
                setPosterLayout(targetLayout);
            } else if (newMode === 'poster') {
                targetLayout = (posterLayout === '1' || posterLayout === '2' || posterLayout === '3' || posterLayout === '4' || posterLayout === '6' || posterLayout === '8' || posterLayout === '12' || posterLayout === '16' || posterLayout === '2_portrait' || posterLayout === '2_landscape' || posterLayout === '3_landscape') ? posterLayout : '6';
                setPosterLayout(targetLayout);
            }
            const count = parseInt(targetLayout) || 6;
            setSelectedProductIds(new Set(matchedIds.slice(0, count)));
            return;
        }

        if (newMode === 'sheet') {
            setShowSelectedOnly(true);
            return;
        }
        let targetLayout = posterLayout;
        if (newMode === 'normal_poster') {
            targetLayout = (posterLayout === '4' || posterLayout === '6' || posterLayout === '8' || posterLayout === '12') ? posterLayout : '6';
            setPosterLayout(targetLayout);
        } else if (newMode === 'poster') {
            targetLayout = (posterLayout === '1' || posterLayout === '2' || posterLayout === '3' || posterLayout === '4' || posterLayout === '6' || posterLayout === '8' || posterLayout === '12' || posterLayout === '16' || posterLayout === '2_portrait' || posterLayout === '2_landscape' || posterLayout === '3_landscape') ? posterLayout : '6';
            setPosterLayout(targetLayout);
        }
        const pool = newMode === 'normal_poster' ? normalProducts : products;
        const count = parseInt(targetLayout) || 6;
        if (pool.length > 0) {
            setSelectedProductIds(new Set(pool.slice(0, count).map(p => p.id)));
        } else {
            setSelectedProductIds(new Set());
        }
    };

    const applyExcelOverridesToCatalog = (matchedList, targetMode = printMode) => {
        const overrideMap = new Map(
            matchedList.map(m => [m.productId, { newPrice: m.newPrice, newMrp: m.newMrp ?? null }])
        );
        const base = originalCatalogRef.current;

        const baseAll = base.allCatalogProducts.length > 0 ? base.allCatalogProducts : allCatalogProducts;
        const baseNormal = base.normalProducts.length > 0 ? base.normalProducts : normalProducts;
        const baseOffers = base.products.length > 0 ? base.products : products;

        const applyPrice = (item) => {
            if (!overrideMap.has(item.id)) return item;
            const { newPrice, newMrp } = overrideMap.get(item.id);
            const mrpOverride = newMrp !== null && newMrp !== undefined ? { mrp: newMrp } : {};
            return targetMode === 'poster'
                ? { ...item, price: newPrice, offerPrice: newPrice, ...mrpOverride }
                : { ...item, price: newPrice, ...mrpOverride };
        };

        const updatedAll = baseAll.map(applyPrice);

        const normalIds = new Set(baseNormal.map(p => p.id));
        const extraMatchedForNormal = updatedAll.filter(p => overrideMap.has(p.id) && !normalIds.has(p.id));
        const updatedNormal = [...baseNormal.map(applyPrice), ...extraMatchedForNormal];

        let updatedOffers = baseOffers.map(applyPrice);
        if (targetMode === 'poster') {
            const offerIds = new Set(baseOffers.map(p => p.id));
            const extraMatchedForOffers = updatedAll.filter(p => overrideMap.has(p.id) && !offerIds.has(p.id));
            updatedOffers = [...updatedOffers, ...extraMatchedForOffers];
        }

        setAllCatalogProducts(updatedAll);
        setNormalProducts(updatedNormal);
        setProducts(updatedOffers);
    };

    const handleExcelPriceUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const data = new Uint8Array(evt.target.result);
                const wb = XLSX.read(data, { type: 'array' });
                const wsname = wb.SheetNames[0];
                if (!wsname) {
                    alert('The uploaded workbook has no sheets.');
                    return;
                }
                const ws = wb.Sheets[wsname];
                const sheetRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                const { rows: parsedRows } = extractNamePriceRowsFromSheet(sheetRows);

                if (parsedRows.length === 0) {
                    alert('No Product Name and Price rows were found in the uploaded Excel sheet.');
                    return;
                }

                const catalogSource = originalCatalogRef.current.allCatalogProducts.length > 0
                    ? originalCatalogRef.current.allCatalogProducts
                    : allCatalogProducts;

                const result = matchExcelRowsToProducts(parsedRows, catalogSource);
                const orderMap = new Map(result.matched.map((m, idx) => [m.productId, idx]));

                if (result.matched.length > 0) {
                    applyExcelOverridesToCatalog(result.matched, printMode);
                    const matchedIds = result.matched.map(m => m.productId);
                    if (printMode === 'sheet') {
                        setSelectedProductIds(new Set(matchedIds));
                        setShowSelectedOnly(true);
                    } else {
                        const limit = parseInt(posterLayout) || 6;
                        setSelectedProductIds(new Set(matchedIds.slice(0, limit)));
                    }
                }

                setExcelUploadResult({
                    fileName: file.name,
                    totalRows: result.totalRows,
                    matched: result.matched,
                    unmatched: result.unmatched,
                    orderMap,
                    savedToDb: false,
                });
                setShowExcelDetails(result.matched.length === 0 || result.unmatched.length > 0);
            } catch (err) {
                console.error('Error reading Excel file:', err);
                alert('Failed to read the uploaded file. Please upload a valid .xlsx, .xls, or .csv file.');
            } finally {
                if (excelFileInputRef.current) {
                    excelFileInputRef.current.value = '';
                }
            }
        };
        reader.readAsArrayBuffer(file);
    };

    const handleDownloadExcelSample = () => {
        const sampleSource = (originalCatalogRef.current.allCatalogProducts.length > 0
            ? originalCatalogRef.current.allCatalogProducts
            : allCatalogProducts
        ).slice(0, 3);

        const sampleData = sampleSource.length > 0
            ? sampleSource.map(p => ({
                'Product Name': p.name,
                'Price': p.offerPrice || p.price || 99,
                'MRP': p.mrp || p.price || 120,
            }))
            : [
                { 'Product Name': 'SAMPLE PRODUCT 1', 'Price': 99, 'MRP': 120 },
                { 'Product Name': 'SAMPLE PRODUCT 2', 'Price': 149, 'MRP': 180 },
            ];

        const ws = XLSX.utils.json_to_sheet(sampleData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Offer Prices');
        XLSX.writeFile(wb, 'print_offers_sample.xlsx');
    };

    const handleClearExcelUpload = () => {
        const base = originalCatalogRef.current;
        if (base.allCatalogProducts.length > 0) {
            setAllCatalogProducts(base.allCatalogProducts);
            setNormalProducts(base.normalProducts);
            setProducts(base.products);
        }
        setExcelUploadResult(null);
        setShowExcelDetails(false);
        if (excelFileInputRef.current) {
            excelFileInputRef.current.value = '';
        }
    };

    const handleSaveExcelPricesToDb = async () => {
        if (!excelUploadResult || excelUploadResult.matched.length === 0) return;

        const hasMrpUpdates = excelUploadResult.matched.some(
            m => m.newMrp !== null && m.newMrp !== undefined
        );
        const baseFieldLabel = printMode === 'poster' ? 'offer prices' : 'prices';
        const fieldLabel = hasMrpUpdates ? `${baseFieldLabel} & MRP` : baseFieldLabel;
        if (!confirm(`Save the uploaded ${fieldLabel} for ${excelUploadResult.matched.length} matched product(s) to the database?`)) {
            return;
        }

        setSavingExcelToDb(true);
        try {
            const matchedList = excelUploadResult.matched;
            const fieldToUpdate = printMode === 'poster' ? 'offerPrice' : 'price';

            for (let i = 0; i < matchedList.length; i += 500) {
                const chunk = matchedList.slice(i, i + 500);
                const batch = writeBatch(db);
                for (const item of chunk) {
                    const productRef = doc(db, 'products', item.productId);
                    const updatePayload = { [fieldToUpdate]: item.newPrice };
                    if (item.newMrp !== null && item.newMrp !== undefined) {
                        updatePayload.mrp = item.newMrp;
                    }
                    batch.update(productRef, updatePayload);
                }
                await batch.commit();
            }

            // Promote current updated lists to be the new baseline
            originalCatalogRef.current = {
                products,
                normalProducts,
                allCatalogProducts,
            };
            setExcelUploadResult(prev => (prev ? { ...prev, savedToDb: true } : prev));
            alert(`Successfully saved new ${fieldLabel} for ${matchedList.length} product(s) to database!`);
        } catch (err) {
            console.error('Error saving Excel prices to database:', err);
            alert('Failed to save prices to database. Please try again.');
        } finally {
            setSavingExcelToDb(false);
        }
    };

    // Auto update selection when layout changes
    const handlePosterLayoutChange = (newLayout) => {
        setPosterLayout(newLayout);
        const count = parseInt(newLayout);
        if (excelUploadResult?.matched?.length > 0) {
            const matchedIds = excelUploadResult.matched.slice(0, count).map(m => m.productId);
            setSelectedProductIds(new Set(matchedIds));
            return;
        }
        const pool = printMode === 'normal_poster' ? normalProducts : products;
        if (pool.length > 0) {
            const nextIds = new Set(pool.slice(0, count).map(p => p.id));
            setSelectedProductIds(nextIds);
        }
    };

    const toggleProductSelection = (id) => {
        setSelectedProductIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                // Unlimited selection for standard tag sheet mode; limit only for poster mode layouts
                if (printMode === 'sheet') {
                    next.add(id);
                } else {
                    const limit = parseInt(posterLayout);
                    if (next.size < limit) {
                        next.add(id);
                    } else {
                        alert(`You can only select up to ${limit} products for this poster layout. Deselect another product first.`);
                    }
                }
            }
            return next;
        });
        if (printMode === 'sheet') {
            setShowSelectedOnly(true);
        }
    };

    const autoSelectProducts = () => {
        const count = parseInt(posterLayout);
        const pool = printMode === 'normal_poster' ? normalProducts : products;
        const nextIds = new Set(pool.slice(0, count).map(p => p.id));
        setSelectedProductIds(nextIds);
    };

    const clearProductSelection = () => {
        setSelectedProductIds(new Set());
    };

    const handleBannerUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setBannerImage(event.target.result);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleTextBannerBgUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setTextBannerBgImage(event.target.result);
            };
            reader.readAsDataURL(file);
        }
    };

    const resetScaledPreviewInClone = (clonedDoc, clonedEl) => {
        if (!clonedDoc) return;
        clonedDoc.querySelectorAll('.a4-preview-scaler-outer').forEach((el) => {
            el.style.width = 'auto';
            el.style.height = 'auto';
            el.style.overflow = 'visible';
        });
        clonedDoc.querySelectorAll('.a4-preview-scaler-inner').forEach((el) => {
            el.style.transform = 'none';
            el.style.width = 'auto';
            el.style.height = 'auto';
        });
        if (clonedEl) {
            clonedEl.style.border = 'none';
            clonedEl.style.boxShadow = 'none';
        }
    };

    const handleSaveCardAsPng = async (productId, productName) => {
        setSaving(true);
        try {
            const html2canvas = (await import('html2canvas-pro')).default;
            const element = document.getElementById(`offer-card-${productId}`);
            if (!element) {
                alert("Error: Card element not found.");
                return;
            }

            const canvas = await html2canvas(element, {
                scale: 4, // High resolution
                useCORS: true,
                backgroundColor: '#ffffff',
                windowWidth: Math.max(document.documentElement.scrollWidth, 1400),
                windowHeight: Math.max(document.documentElement.scrollHeight, 10000),
                onclone: (clonedDoc, clonedEl) => resetScaledPreviewInClone(clonedDoc, clonedEl),
                logging: false
            });

            const dataUrl = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.download = `${productName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-offer.png`;
            link.href = dataUrl;
            link.click();
        } catch (error) {
            console.error("Error saving card as PNG:", error);
            alert("Failed to save card as PNG. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    // Poster orientation and page orientation details
    const isLandscapePoster = posterOrientation === 'landscape' || posterLayout === '2_landscape' || posterLayout === '3_landscape';
    const isSheetLandscape = layout !== 'portrait' && layout !== 'portrait_12';
    const isPageLandscape = (printMode === 'poster' || printMode === 'normal_poster')
        ? isLandscapePoster 
        : isSheetLandscape;

    // Auto-enable 90-degree portrait-paper rotation on iOS WebKit devices (which ignore @page { size: landscape })
    useEffect(() => {
        if (typeof navigator === 'undefined') return;
        const ua = navigator.userAgent || '';
        const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (isIOS) {
            setRotateLandscapeForPortraitPrint(true);
        }
    }, []);

    // Auto-fit A4 preview inside mobile/tablet viewports without awkward horizontal scrolling
    useEffect(() => {
        const updateScale = () => {
            if (!fitPreviewToScreen) {
                setPreviewScale(1);
                return;
            }
            const containerEl = previewViewportRef.current;
            const containerWidth = containerEl
                ? containerEl.clientWidth
                : (typeof window !== 'undefined' ? window.innerWidth - 24 : 1200);
            const targetWidthPx = isPageLandscape ? 1122.52 : 793.70;
            const availableWidth = Math.max(240, containerWidth - 8);
            const nextScale = Math.min(1, availableWidth / targetWidthPx);
            setPreviewScale(nextScale);
        };

        updateScale();

        let observer;
        if (typeof ResizeObserver !== 'undefined' && previewViewportRef.current) {
            observer = new ResizeObserver(updateScale);
            observer.observe(previewViewportRef.current);
        }
        window.addEventListener('resize', updateScale);
        return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', updateScale);
        };
    }, [fitPreviewToScreen, isPageLandscape, printMode, layout, posterLayout, loading, selectedProductIds.size]);

    const printDynamicCss = useMemo(() => {
        const useRotatedPortraitForLandscape = isPageLandscape && rotateLandscapeForPortraitPrint;
        const pageOrientationKeyword = (!isPageLandscape || useRotatedPortraitForLandscape) ? 'portrait' : 'landscape';

        const frameRules = useRotatedPortraitForLandscape
            ? `
                .print-page-frame {
                    position: relative !important;
                    width: 210mm !important;
                    min-width: 210mm !important;
                    max-width: 210mm !important;
                    height: 297mm !important;
                    min-height: 297mm !important;
                    max-height: 297mm !important;
                    margin: 0 auto !important;
                    padding: 0 !important;
                    overflow: hidden !important;
                    box-sizing: border-box !important;
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                    page-break-after: always !important;
                    break-after: page !important;
                }
                .print-page-frame.is-last-page,
                .sheet-page-wrapper:last-child .print-page-frame {
                    page-break-after: auto !important;
                    break-after: auto !important;
                }
                .print-page-frame > .promotional-poster-target,
                .print-page-frame > .sheet-page {
                    position: absolute !important;
                    top: 0 !important;
                    left: 0 !important;
                    width: 297mm !important;
                    min-width: 297mm !important;
                    max-width: 297mm !important;
                    height: 210mm !important;
                    min-height: 210mm !important;
                    max-height: 210mm !important;
                    transform-origin: top left !important;
                    transform: translateX(210mm) rotate(90deg) !important;
                    margin: 0 !important;
                    border: none !important;
                    box-shadow: none !important;
                }
            `
            : `
                .print-page-frame {
                    position: relative !important;
                    width: ${isPageLandscape ? '297mm' : '210mm'} !important;
                    min-width: ${isPageLandscape ? '297mm' : '210mm'} !important;
                    max-width: ${isPageLandscape ? '297mm' : '210mm'} !important;
                    height: ${isPageLandscape ? '210mm' : '297mm'} !important;
                    min-height: ${isPageLandscape ? '210mm' : '297mm'} !important;
                    max-height: ${isPageLandscape ? '210mm' : '297mm'} !important;
                    margin: 0 auto !important;
                    padding: 0 !important;
                    overflow: hidden !important;
                    box-sizing: border-box !important;
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                    page-break-after: always !important;
                    break-after: page !important;
                }
                .print-page-frame.is-last-page,
                .sheet-page-wrapper:last-child .print-page-frame {
                    page-break-after: auto !important;
                    break-after: auto !important;
                }
                .promotional-poster-target {
                    width: ${isLandscapePoster ? '297mm' : '210mm'} !important;
                    min-width: ${isLandscapePoster ? '297mm' : '210mm'} !important;
                    max-width: ${isLandscapePoster ? '297mm' : '210mm'} !important;
                    height: ${isLandscapePoster ? '210mm' : '297mm'} !important;
                    min-height: ${isLandscapePoster ? '210mm' : '297mm'} !important;
                    max-height: ${isLandscapePoster ? '210mm' : '297mm'} !important;
                    padding: 0 !important;
                    margin: 0 !important;
                    box-sizing: border-box !important;
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                    border: none !important;
                    box-shadow: none !important;
                }
                .sheet-page {
                    width: ${isSheetLandscape ? '297mm' : '210mm'} !important;
                    min-width: ${isSheetLandscape ? '297mm' : '210mm'} !important;
                    max-width: ${isSheetLandscape ? '297mm' : '210mm'} !important;
                    height: ${isSheetLandscape ? '210mm' : '297mm'} !important;
                    min-height: ${isSheetLandscape ? '210mm' : '297mm'} !important;
                    max-height: ${isSheetLandscape ? '210mm' : '297mm'} !important;
                    padding: 3mm 4mm 2mm 4mm !important;
                    margin: 0 !important;
                    box-sizing: border-box !important;
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                    border: none !important;
                    box-shadow: none !important;
                }
            `;

        return `
            @page {
                size: A4 ${pageOrientationKeyword};
                margin: 0mm !important;
            }
            @media print {
                html, body {
                    margin: 0 !important;
                    padding: 0 !important;
                    width: 100% !important;
                    height: auto !important;
                    min-height: 0 !important;
                    display: block !important;
                    background: #ffffff !important;
                    overflow: visible !important;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                body > div, main {
                    margin: 0 !important;
                    padding: 0 !important;
                    max-width: none !important;
                    width: 100% !important;
                    height: auto !important;
                    min-height: 0 !important;
                    display: block !important;
                    overflow: visible !important;
                }
                #print-offers-container {
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    padding: 0 !important;
                    margin: 0 !important;
                    background: #ffffff !important;
                }
                .a4-preview-scaler-outer {
                    width: auto !important;
                    height: auto !important;
                    min-height: 0 !important;
                    overflow: visible !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    display: block !important;
                }
                .a4-preview-scaler-inner {
                    transform: none !important;
                    width: auto !important;
                    height: auto !important;
                    margin: 0 !important;
                }
                .sheet-page-wrapper {
                    margin: 0 !important;
                    padding: 0 !important;
                    display: block !important;
                    width: auto !important;
                }
                ${frameRules}
                .sheet-tag-cell {
                    border: 1px dashed #9ca3af !important;
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                    box-sizing: border-box !important;
                }
                .sheet-tag-card {
                    border: 2px solid #000000 !important;
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                    box-sizing: border-box !important;
                }
                .grid {
                    display: grid !important;
                    width: 100% !important;
                    margin: 0 !important;
                    padding: 0 !important;
                }
                .page-break-inside-avoid {
                    page-break-inside: avoid !important;
                    break-inside: avoid !important;
                }
            }
        `;
    }, [isPageLandscape, isLandscapePoster, isSheetLandscape, rotateLandscapeForPortraitPrint]);

    // Inject @page & @media print rules directly into document.head so mobile browsers always respect orientation
    useEffect(() => {
        if (typeof document === 'undefined') return;
        const styleId = 'print-offers-dynamic-page-style';
        let styleEl = document.getElementById(styleId);
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = styleId;
            document.head.appendChild(styleEl);
        }
        styleEl.textContent = printDynamicCss;
        return () => {
            const existing = document.getElementById(styleId);
            if (existing && existing.parentNode) {
                existing.parentNode.removeChild(existing);
            }
        };
    }, [printDynamicCss]);

    const handlePrint = () => {
        if (typeof document !== 'undefined') {
            const styleEl = document.getElementById('print-offers-dynamic-page-style');
            if (styleEl) {
                styleEl.textContent = printDynamicCss;
            }
        }
        if (typeof window !== 'undefined') {
            window.print();
        }
    };

    const handleDownloadPdf = async () => {
        setSaving(true);
        setSavingProgress('Building PDF...');
        try {
            const html2canvas = (await import('html2canvas-pro')).default;
            const targetWidthPx = isPageLandscape ? 1122.52 : 793.70;
            const targetHeightPx = isPageLandscape ? 793.70 : 1122.52;
            const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
            const renderScale = isMobileViewport ? 2.5 : 3.0;

            if (printMode === 'poster' || printMode === 'normal_poster') {
                const element =
                    document.getElementById('normal-poster-a4-target') ||
                    document.getElementById('promotional-poster-a4-target');
                if (!element) {
                    alert('Error: Poster element not found.');
                    return;
                }

                const canvas = await html2canvas(element, {
                    scale: renderScale,
                    useCORS: true,
                    backgroundColor: '#ffffff',
                    width: targetWidthPx,
                    height: targetHeightPx,
                    scrollX: 0,
                    scrollY: 0,
                    windowWidth: Math.max(document.documentElement.scrollWidth, 1400),
                    windowHeight: Math.max(document.documentElement.scrollHeight, 10000),
                    onclone: (clonedDoc, clonedEl) => resetScaledPreviewInClone(clonedDoc, clonedEl),
                    logging: false
                });

                const pdfBlob = buildPdfFromCanvasPages([{ canvas, isLandscape: isLandscapePoster }], isLandscapePoster);
                const fileName = printMode === 'normal_poster'
                    ? `normal-price-poster-${posterLayout}-${isLandscapePoster ? 'landscape' : 'portrait'}.pdf`
                    : `promotional-poster-${posterLayout}-${isLandscapePoster ? 'landscape' : 'portrait'}.pdf`;
                downloadPdfBlob(pdfBlob, fileName);
                return;
            }

            const pageElements = document.querySelectorAll('#print-offers-container .sheet-page');
            if (!pageElements || pageElements.length === 0) {
                alert('No tag sheets found to export. Please select tags first.');
                return;
            }

            const total = pageElements.length;
            const capturedPages = [];
            for (let i = 0; i < total; i++) {
                setSavingProgress(total > 1 ? `PDF Page ${i + 1} of ${total}...` : 'Building PDF...');
                const canvas = await html2canvas(pageElements[i], {
                    scale: renderScale,
                    useCORS: true,
                    backgroundColor: '#ffffff',
                    width: targetWidthPx,
                    height: targetHeightPx,
                    scrollX: 0,
                    scrollY: 0,
                    windowWidth: Math.max(document.documentElement.scrollWidth, 1400),
                    windowHeight: Math.max(document.documentElement.scrollHeight, 10000),
                    onclone: (clonedDoc, clonedEl) => resetScaledPreviewInClone(clonedDoc, clonedEl),
                    logging: false
                });
                capturedPages.push({ canvas, isLandscape: isSheetLandscape });
            }

            const pdfBlob = buildPdfFromCanvasPages(capturedPages, isSheetLandscape);
            downloadPdfBlob(pdfBlob, `standard-tags-sheet-${layout}.pdf`);
        } catch (error) {
            console.error('Error generating A4 PDF:', error);
            alert('Failed to generate A4 PDF. Please try again.');
        } finally {
            setSaving(false);
            setSavingProgress('');
        }
    };

    const handleOrientationChange = (newOrientation) => {
        setPosterOrientation(newOrientation);
        if (newOrientation === 'portrait' && (posterLayout === '2_landscape' || posterLayout === '3_landscape')) {
            setPosterLayout('4');
        } else if (newOrientation === 'landscape' && posterLayout === '2_portrait') {
            setPosterLayout('2_landscape');
        }
    };

    const downloadCanvasBlob = (canvas, filename) => {
        return new Promise((resolve) => {
            if (canvas.toBlob) {
                canvas.toBlob((blob) => {
                    if (!blob) {
                        const dataUrl = canvas.toDataURL('image/png');
                        const link = document.createElement('a');
                        link.download = filename;
                        link.href = dataUrl;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        resolve();
                        return;
                    }
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.download = filename;
                    link.href = url;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    setTimeout(() => {
                        URL.revokeObjectURL(url);
                        resolve();
                    }, 250);
                }, 'image/png');
            } else {
                const dataUrl = canvas.toDataURL('image/png');
                const link = document.createElement('a');
                link.download = filename;
                link.href = dataUrl;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                resolve();
            }
        });
    };

    const handleSavePageAsPng = async (pageIdx, totalPages) => {
        setSaving(true);
        setSavingProgress(`Saving Sheet ${pageIdx + 1}...`);
        try {
            const html2canvas = (await import('html2canvas-pro')).default;
            const pageEl = document.getElementById(`sheet-page-${pageIdx}`) || 
                           document.querySelectorAll('#print-offers-container .sheet-page')[pageIdx];
            if (!pageEl) {
                alert(`Error: Sheet page ${pageIdx + 1} not found.`);
                return;
            }

            const targetWidthPx = isSheetLandscape ? 1122.52 : 793.70;
            const targetHeightPx = isSheetLandscape ? 793.70 : 1122.52;

            const canvas = await html2canvas(pageEl, {
                scale: 3.125,
                useCORS: true,
                backgroundColor: '#ffffff',
                width: targetWidthPx,
                height: targetHeightPx,
                scrollX: 0,
                scrollY: 0,
                windowWidth: Math.max(document.documentElement.scrollWidth, 1400),
                windowHeight: Math.max(document.documentElement.scrollHeight, 10000),
                onclone: (clonedDoc, clonedEl) => resetScaledPreviewInClone(clonedDoc, clonedEl),
                logging: false
            });

            const fileName = (totalPages > 1)
                ? `standard-tags-sheet-${layout}-page-${pageIdx + 1}.png`
                : `standard-tags-sheet-${layout}.png`;

            await downloadCanvasBlob(canvas, fileName);
        } catch (error) {
            console.error("Error saving sheet page as PNG:", error);
            alert("Failed to save sheet page as PNG. Please try again.");
        } finally {
            setSaving(false);
            setSavingProgress('');
        }
    };

    const handleSaveAllAsPng = async () => {
        setSaving(true);
        try {
            const html2canvas = (await import('html2canvas-pro')).default;

            if (printMode === 'poster' || printMode === 'normal_poster') {
                const element = (printMode === 'poster' || printMode === 'normal_poster')
                    ? (document.getElementById('normal-poster-a4-target') || document.getElementById('promotional-poster-a4-target') || document.getElementById('print-offers-container'))
                    : document.getElementById('print-offers-container');
                if (!element) {
                    alert("Error: Print container not found.");
                    return;
                }

                // Calculate exact A4 dimensions at 96 CSS DPI (297mm = 1122.52px, 210mm = 793.70px)
                const targetWidthPx = isLandscapePoster ? 1122.52 : 793.70;
                const targetHeightPx = isLandscapePoster ? 793.70 : 1122.52;

                setSavingProgress('Saving Poster...');
                // Scale 3.125 produces exact 3508px x 2480px (300 DPI A4 print standard)
                const canvas = await html2canvas(element, {
                    scale: 3.125,
                    useCORS: true,
                    backgroundColor: '#ffffff',
                    width: targetWidthPx,
                    height: targetHeightPx,
                    scrollX: 0,
                    scrollY: 0,
                    windowWidth: Math.max(document.documentElement.scrollWidth, 1400),
                    windowHeight: Math.max(document.documentElement.scrollHeight, 10000),
                    onclone: (clonedDoc, clonedEl) => resetScaledPreviewInClone(clonedDoc, clonedEl),
                    logging: false
                });

                const downloadName = printMode === 'normal_poster'
                    ? `normal-price-poster-${posterLayout}-${isLandscapePoster ? 'landscape' : 'portrait'}.png` 
                    : `promotional-poster-${posterLayout}-${isLandscapePoster ? 'landscape' : 'portrait'}.png`;

                await downloadCanvasBlob(canvas, downloadName);
                return;
            }

            // STANDARD TAG SHEET MODE: Save each sheet page as its own PNG
            const pageElements = document.querySelectorAll('#print-offers-container .sheet-page');
            if (!pageElements || pageElements.length === 0) {
                alert("No tag sheets found to save. Please select tags first.");
                return;
            }

            const targetWidthPx = isSheetLandscape ? 1122.52 : 793.70;
            const targetHeightPx = isSheetLandscape ? 793.70 : 1122.52;
            const total = pageElements.length;

            for (let i = 0; i < total; i++) {
                const pageEl = pageElements[i];
                setSavingProgress(total > 1 ? `Saving Sheet ${i + 1} of ${total}...` : 'Saving Sheet...');

                // Small pause between multiple page renders to allow browser to handle downloads cleanly
                if (i > 0) {
                    await new Promise(resolve => setTimeout(resolve, 600));
                }

                const canvas = await html2canvas(pageEl, {
                    scale: 3.125,
                    useCORS: true,
                    backgroundColor: '#ffffff',
                    width: targetWidthPx,
                    height: targetHeightPx,
                    scrollX: 0,
                    scrollY: 0,
                    windowWidth: Math.max(document.documentElement.scrollWidth, 1400),
                    windowHeight: Math.max(document.documentElement.scrollHeight, 10000),
                    onclone: (clonedDoc, clonedEl) => resetScaledPreviewInClone(clonedDoc, clonedEl),
                    logging: false
                });

                const fileName = total > 1
                    ? `standard-tags-sheet-${layout}-page-${i + 1}.png`
                    : `standard-tags-sheet-${layout}.png`;

                await downloadCanvasBlob(canvas, fileName);
            }
        } catch (error) {
            console.error("Error saving sheet as PNG:", error);
            alert("Failed to save sheet as PNG. Please try again.");
        } finally {
            setSaving(false);
            setSavingProgress('');
        }
    };

    if (loading) return <div className="text-center p-10">Loading Products...</div>;

    if (products.length === 0 && normalProducts.length === 0) return <div className="text-center p-10">No products found to print.</div>;

    // Filter and pad products for Poster Mode & Sheet Selection
    const currentPool = (printMode === 'normal_poster' || printMode === 'sheet') 
        ? (normalProducts.length > 0 ? normalProducts : products) 
        : products;
    const selectableProducts = currentPool.filter(p => 
        (p.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.brand || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const sortByExcelOrder = (list) => {
        const orderMap = excelUploadResult?.orderMap;
        if (!orderMap || orderMap.size === 0) return list;
        return [...list].sort((a, b) => {
            const idxA = orderMap.has(a.id) ? orderMap.get(a.id) : Number.MAX_SAFE_INTEGER;
            const idxB = orderMap.has(b.id) ? orderMap.get(b.id) : Number.MAX_SAFE_INTEGER;
            return idxA - idxB;
        });
    };

    const selectedProducts = sortByExcelOrder(currentPool.filter(p => selectedProductIds.has(p.id)));
    const paddedProducts = [...selectedProducts];
    const totalRequired = parseInt(posterLayout);
    while (paddedProducts.length < totalRequired) {
        paddedProducts.push({
            id: `placeholder-${paddedProducts.length}`,
            isPlaceholder: true,
            name: printMode === 'normal_poster' ? 'Product Slot' : 'Offer Slot',
            offerPrice: '0.00',
            price: '0.00'
        });
    }

    // Grid details for Poster
    const posterCols = getPosterCols(posterLayout, isLandscapePoster);
    const posterRows = Math.ceil(totalRequired / posterCols);
    // Mathematically split remaining A4 height: A4 Portrait = 297mm (Grid = 210mm). A4 Landscape = 210mm (Grid = 134mm).
    const gridAvailableHeight = isLandscapePoster ? 134 : 210;
    const posterCardHeight = `${gridAvailableHeight / posterRows}mm`;

    // Standard Tag Sheet pagination calculation for UI counts
    const calculatedSheetItemsPerPage = getSheetItemsPerPage(layout);

    const sheetPool = normalProducts.length > 0 ? normalProducts : products;
    const sheetHasSelection = selectedProductIds.size > 0;
    const sheetSourcePool = sortByExcelOrder(
        (showSelectedOnly || sheetHasSelection)
            ? sheetPool.filter(p => selectedProductIds.has(p.id))
            : sheetPool
    );
    const sheetPagesCount = sheetSourcePool.length > 0 
        ? Math.ceil(sheetSourcePool.length / calculatedSheetItemsPerPage) 
        : 0;

    const posterLayoutConfigs = {
        '1': {
            imageTop: '65px',
            imageBottom: '180px',
            titleFontSize: 'text-[30px] sm:text-[36px] md:text-[42px]',
            priceFontSize: 'text-[42px] sm:text-[52px] md:text-[62px]',
            oldPriceFontSize: 'text-xl sm:text-2xl',
            unitFontSize: 'text-lg sm:text-xl',
            discountFontSize: 'text-base sm:text-lg'
        },
        '2_landscape': {
            imageTop: '55px',
            imageBottom: '145px',
            titleFontSize: 'text-[22px] sm:text-[26px] md:text-[30px]',
            priceFontSize: 'text-[30px] sm:text-[36px] md:text-[44px]',
            oldPriceFontSize: 'text-lg sm:text-xl',
            unitFontSize: 'text-base sm:text-lg',
            discountFontSize: 'text-sm sm:text-base'
        },
        '3_landscape': {
            imageTop: '45px',
            imageBottom: '120px',
            titleFontSize: 'text-[16px] sm:text-[18px] md:text-[20px]',
            priceFontSize: 'text-[22px] sm:text-[26px] md:text-[30px]',
            oldPriceFontSize: 'text-sm sm:text-base',
            unitFontSize: 'text-xs sm:text-sm',
            discountFontSize: 'text-[11px] sm:text-xs'
        },
        '2_portrait': {
            imageTop: '50px',
            imageBottom: '140px',
            titleFontSize: 'text-[20px] sm:text-[22px] md:text-[24px]',
            priceFontSize: 'text-[24px] sm:text-[28px] md:text-[32px]',
            oldPriceFontSize: 'text-base sm:text-lg',
            unitFontSize: 'text-sm sm:text-base',
            discountFontSize: 'text-xs sm:text-sm'
        },
        '2': {
            imageTop: '50px',
            imageBottom: '140px',
            titleFontSize: 'text-[20px] sm:text-[22px] md:text-[24px]',
            priceFontSize: 'text-[24px] sm:text-[28px] md:text-[32px]',
            oldPriceFontSize: 'text-base sm:text-lg',
            unitFontSize: 'text-sm sm:text-base',
            discountFontSize: 'text-xs sm:text-sm'
        },
        '4': {
            imageTop: '50px',
            imageBottom: '135px',
            titleFontSize: 'text-[22px] sm:text-[24px] md:text-[26px]',
            priceFontSize: 'text-[26px] sm:text-[30px] md:text-[34px]',
            oldPriceFontSize: 'text-base sm:text-lg',
            unitFontSize: 'text-sm sm:text-base',
            discountFontSize: 'text-xs sm:text-sm'
        },
        '6': {
            imageTop: '45px',
            imageBottom: '110px',
            titleFontSize: 'text-[18px] sm:text-[20px] md:text-[22px]',
            priceFontSize: 'text-[22px] sm:text-[24px] md:text-[26px]',
            oldPriceFontSize: 'text-xs sm:text-sm',
            unitFontSize: 'text-[11px] sm:text-xs',
            discountFontSize: 'text-[10px] sm:text-xs'
        },
        '8': {
            imageTop: '40px',
            imageBottom: '95px',
            titleFontSize: 'text-[15px] sm:text-[16px] md:text-[18px]',
            priceFontSize: 'text-[18px] sm:text-[20px] md:text-[22px]',
            oldPriceFontSize: 'text-[11px] sm:text-xs',
            unitFontSize: 'text-[10px] sm:text-[11px]',
            discountFontSize: 'text-[9px] sm:text-[10px]'
        },
        '12': {
            imageTop: '30px',
            imageBottom: '75px',
            titleFontSize: 'text-[13px] sm:text-[14.5px] md:text-[16px]',
            priceFontSize: 'text-[15px] sm:text-[17px] md:text-[19px]',
            oldPriceFontSize: 'text-[10px] sm:text-[11.5px]',
            unitFontSize: 'text-[9.5px] sm:text-[11px]',
            discountFontSize: 'text-[8.5px] sm:text-[10px]'
        },
        '16': {
            imageTop: '25px',
            imageBottom: '65px',
            titleFontSize: 'text-[11px] sm:text-[12.5px] md:text-[14px]',
            priceFontSize: 'text-[13px] sm:text-[15px] md:text-[17px]',
            oldPriceFontSize: 'text-[8.5px] sm:text-[10px]',
            unitFontSize: 'text-[8px] sm:text-[9.5px]',
            discountFontSize: 'text-[7.5px] sm:text-[9px]'
        }
    };

    const config = posterLayoutConfigs[posterLayout] || posterLayoutConfigs['6'];

    const targetA4WidthPx = isPageLandscape ? 1122.52 : 793.70;
    const targetA4HeightPx = isPageLandscape ? 793.70 : 1122.52;
    const activePreviewScale = fitPreviewToScreen ? previewScale : 1;
    const scaledA4WidthPx = Math.round(targetA4WidthPx * activePreviewScale);
    const scaledA4HeightPx = Math.round(targetA4HeightPx * activePreviewScale);
    const isPosterMode = printMode === 'poster' || printMode === 'normal_poster';
    const hasActionableSelection = printMode === 'sheet'
        ? (selectedProductIds.size > 0 || !showSelectedOnly)
        : selectedProductIds.size > 0;

    return (
        <div className="bg-white min-h-screen pb-24 md:pb-8 text-black print:min-h-0 print:pb-0">
            {/* Print Controls Studio - Hidden when printing */}
            <div className="print:hidden px-2.5 py-3 sm:p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-200 mb-3 space-y-3">
                {/* Top Header + Mode Switcher + Desktop Export Actions */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <h1 className="text-lg sm:text-2xl font-extrabold text-blue-900 tracking-tight leading-tight">
                                Print Offers &amp; Posters
                            </h1>
                            <p className="text-[11px] sm:text-xs text-blue-700/80 font-medium">
                                Mobile-first A4 tag sheets &amp; posters. Tap any item to edit.
                            </p>
                        </div>

                        {/* Quick Excel Status Pill on Mobile */}
                        {excelUploadResult && (
                            <button
                                type="button"
                                onClick={() => setActiveControlTab('excel')}
                                className="lg:hidden shrink-0 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-xs cursor-pointer"
                            >
                                <FaFileExcel className="w-3 h-3" /> {excelUploadResult.matched.length} Matched
                            </button>
                        )}
                    </div>

                    {/* 3-Tab Print Mode Switcher */}
                    <div className="grid grid-cols-3 gap-1.5 w-full lg:w-auto">
                        <button
                            type="button"
                            onClick={() => handleModeChange('sheet')}
                            className={`px-2 sm:px-3.5 py-2.5 rounded-xl font-extrabold transition-all shadow-xs text-[11px] sm:text-xs cursor-pointer flex items-center justify-center gap-1.5 ${printMode === 'sheet' ? 'bg-primary text-white ring-2 ring-emerald-400' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}
                        >
                            <span>🏷️</span>
                            <span className="truncate">Tag Sheets</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleModeChange('poster')}
                            className={`px-2 sm:px-3.5 py-2.5 rounded-xl font-extrabold transition-all shadow-xs text-[11px] sm:text-xs cursor-pointer flex items-center justify-center gap-1.5 ${printMode === 'poster' ? 'bg-indigo-600 text-white ring-2 ring-indigo-400' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}
                        >
                            <span>📢</span>
                            <span className="truncate">Offer Poster</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleModeChange('normal_poster')}
                            className={`px-2 sm:px-3.5 py-2.5 rounded-xl font-extrabold transition-all shadow-xs text-[11px] sm:text-xs cursor-pointer flex items-center justify-center gap-1.5 ${printMode === 'normal_poster' ? 'bg-emerald-600 text-white ring-2 ring-emerald-400' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}
                        >
                            <span>✨</span>
                            <span className="truncate">Price Poster</span>
                        </button>
                    </div>
                </div>

                {/* Active Excel Summary Strip (Visible across tabs when an Excel file is loaded) */}
                {excelUploadResult && activeControlTab !== 'excel' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="font-extrabold text-emerald-900 truncate max-w-[160px] sm:max-w-[260px]">
                                📄 {excelUploadResult.fileName}
                            </span>
                            <span className="px-2 py-0.5 rounded-full font-extrabold bg-emerald-600 text-white text-[10px]">
                                {excelUploadResult.matched.length} Matched
                            </span>
                            {excelUploadResult.unmatched.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full font-extrabold bg-amber-100 text-amber-800 border border-amber-300 text-[10px]">
                                    {excelUploadResult.unmatched.length} Unmatched
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setActiveControlTab('excel')}
                                className="text-[11px] font-extrabold text-emerald-800 hover:underline cursor-pointer"
                            >
                                Manage Excel
                            </button>
                            <button
                                type="button"
                                onClick={handleClearExcelUpload}
                                className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                            >
                                Reset
                            </button>
                        </div>
                    </div>
                )}

                {/* Studio Navigation Tabs (Keeps Mobile Clean & Easy without Endless Scrolling) */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                    <div className="grid grid-cols-3 border-b border-gray-200 bg-gray-50/80 p-1 gap-1">
                        <button
                            type="button"
                            onClick={() => setActiveControlTab('products')}
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                activeControlTab === 'products'
                                    ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <FaBoxOpen className="text-emerald-600 text-xs shrink-0" />
                            <span className="sm:hidden">Items</span>
                            <span className="hidden sm:inline">Layout &amp; Items</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                {isPosterMode ? `${selectedProductIds.size}/${totalRequired}` : selectedProductIds.size}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveControlTab('design')}
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                activeControlTab === 'design'
                                    ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <FaSlidersH className="text-indigo-600 text-xs shrink-0" />
                            <span className="sm:hidden">Design</span>
                            <span className="hidden sm:inline">Design &amp; Text</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveControlTab('excel')}
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                activeControlTab === 'excel'
                                    ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <FaFileExcel className="text-emerald-600 text-xs shrink-0" />
                            <span className="sm:hidden">Excel</span>
                            <span className="hidden sm:inline">Excel Import</span>
                            {excelUploadResult && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            )}
                        </button>
                    </div>

                    {/* TAB 1: LAYOUT & PRODUCTS */}
                    {activeControlTab === 'products' && (
                        <div className="p-3 sm:p-4 space-y-3.5">
                            {printMode === 'sheet' ? (
                                <>
                                    {/* Sheet Grid Layout Selector */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <label className="text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                Sheet Orientation &amp; Tag Grid
                                            </label>
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                                {isSheetLandscape ? '🖼️ A4 Landscape (297×210mm)' : '📄 A4 Portrait (210×297mm)'}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-3 sm:grid-cols-5 xl:grid-cols-9 gap-1.5">
                                            {SHEET_LAYOUT_OPTIONS.map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => setLayout(opt.id)}
                                                    className={`px-2 py-2 rounded-xl font-bold text-[11px] sm:text-xs transition-all cursor-pointer flex flex-col items-center justify-center text-center min-h-[46px] ${layout === opt.id ? 'bg-primary text-white shadow-sm ring-2 ring-emerald-400' : 'bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100'}`}
                                                >
                                                    <span className="leading-tight font-extrabold">{opt.title}</span>
                                                    <span className="text-[9.5px] opacity-85">{opt.subtitle}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Selected vs All Catalog Toggle & Saved Presets */}
                                    <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200">
                                        <div className="grid grid-cols-2 sm:inline-flex items-center bg-white p-1 rounded-xl border border-emerald-200">
                                            <button
                                                type="button"
                                                onClick={() => setShowSelectedOnly(true)}
                                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                                    showSelectedOnly
                                                        ? 'bg-emerald-600 text-white shadow-xs'
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                <span>🏷️ Selected</span>
                                                <span className={`px-1.5 rounded-full text-[10px] font-black ${
                                                    showSelectedOnly ? 'bg-white text-emerald-800' : 'bg-gray-100 text-gray-700'
                                                }`}>
                                                    {selectedProductIds.size}
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowSelectedOnly(false)}
                                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                                    !showSelectedOnly
                                                        ? 'bg-emerald-600 text-white shadow-xs'
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                <span>📄 All Items</span>
                                                <span className={`px-1.5 rounded-full text-[10px] font-black ${
                                                    !showSelectedOnly ? 'bg-white text-emerald-800' : 'bg-gray-100 text-gray-700'
                                                }`}>
                                                    {(normalProducts.length > 0 ? normalProducts : products).length}
                                                </span>
                                            </button>
                                        </div>

                                        {/* Saved Presets */}
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <select
                                                value={activePresetId}
                                                onChange={(e) => handleSelectPreset(e.target.value)}
                                                className="bg-white border border-emerald-300 text-gray-900 text-xs font-bold rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer flex-1 sm:flex-initial min-w-[140px]"
                                            >
                                                <option value="">-- Saved Presets --</option>
                                                {savedSelections.map((sel) => (
                                                    <option key={sel.id} value={sel.id}>
                                                        {sel.name} ({sel.productIds.length})
                                                    </option>
                                                ))}
                                            </select>
                                            {activePresetId && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeletePreset(e, activePresetId)}
                                                    className="text-xs text-red-600 hover:bg-red-100 font-bold px-2.5 py-2 bg-red-50 rounded-xl border border-red-200 transition cursor-pointer"
                                                    title="Delete preset"
                                                >
                                                    <FaTrash className="text-[11px]" />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={handleOpenSaveModal}
                                                disabled={selectedProductIds.size === 0}
                                                className="text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold px-3 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                                            >
                                                <FaSave className="text-xs" /> Save ({selectedProductIds.size})
                                            </button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <>
                                    {/* Poster Orientation + Grid Layout */}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <div className="space-y-1.5">
                                            <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                1. Page Orientation
                                            </label>
                                            <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOrientationChange('portrait')}
                                                    className={`py-2.5 px-2 text-xs font-extrabold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                                                        !isLandscapePoster
                                                            ? (printMode === 'normal_poster' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-indigo-600 text-white shadow-sm')
                                                            : 'text-gray-700 hover:bg-gray-200'
                                                    }`}
                                                >
                                                    <span>📄</span> Portrait
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOrientationChange('landscape')}
                                                    className={`py-2.5 px-2 text-xs font-extrabold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                                                        isLandscapePoster
                                                            ? (printMode === 'normal_poster' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-indigo-600 text-white shadow-sm')
                                                            : 'text-gray-700 hover:bg-gray-200'
                                                    }`}
                                                >
                                                    <span>🖼️</span> Landscape
                                                </button>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5 md:col-span-2">
                                            <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                2. {isLandscapePoster ? 'Grid Layout (A4 Landscape)' : 'Grid Layout (A4 Portrait)'}
                                            </label>
                                            <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5">
                                                {(isLandscapePoster ? [
                                                    { id: '4', label: '4 (2×2)' },
                                                    { id: '6', label: '6 (3×2)' },
                                                    { id: '8', label: '8 (4×2)' },
                                                    { id: '12', label: '12 (4×3)' },
                                                    { id: '2', label: '2 (2×1)' },
                                                    { id: '3', label: '3 (3×1)' },
                                                    { id: '1', label: '1 Full' },
                                                    { id: '16', label: '16 Grid' }
                                                ] : [
                                                    { id: '4', label: '4 (2×2)' },
                                                    { id: '6', label: '6 (2×3)' },
                                                    { id: '8', label: '8 (2×4)' },
                                                    { id: '12', label: '12 (3×4)' },
                                                    { id: '1', label: '1 Full' },
                                                    { id: '2_portrait', label: '2 Rows' },
                                                    { id: '16', label: '16 Grid' }
                                                ]).map(item => (
                                                    <button
                                                        type="button"
                                                        key={item.id}
                                                        onClick={() => handlePosterLayoutChange(item.id)}
                                                        className={`sm:flex-1 sm:min-w-[68px] py-2 px-1.5 rounded-xl font-extrabold text-[11px] sm:text-xs transition-all border cursor-pointer ${
                                                            posterLayout === item.id
                                                                ? (printMode === 'normal_poster' ? 'bg-emerald-600 text-white border-transparent shadow-sm' : 'bg-indigo-600 text-white border-transparent shadow-sm')
                                                                : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                                                        }`}
                                                    >
                                                        {item.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Saved Presets Bar */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                                        <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                                            <FaBookmark className="text-emerald-600 text-xs shrink-0" />
                                            <select
                                                value={activePresetId}
                                                onChange={(e) => handleSelectPreset(e.target.value)}
                                                className="bg-white border border-emerald-300 text-gray-800 text-xs font-bold rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer flex-1 sm:flex-initial"
                                            >
                                                <option value="">-- Load Saved Selection --</option>
                                                {savedSelections.map((sel) => (
                                                    <option key={sel.id} value={sel.id}>
                                                        {sel.name} ({sel.productIds.length} items{sel.posterLayout ? `, ${sel.posterLayout}-Grid` : ''})
                                                    </option>
                                                ))}
                                            </select>
                                            {activePresetId && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeletePreset(e, activePresetId)}
                                                    className="text-xs bg-red-100 hover:bg-red-200 text-red-700 font-bold px-2.5 py-1.5 rounded-xl transition cursor-pointer"
                                                    title="Delete active selection preset"
                                                >
                                                    <FaTrash className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleOpenSaveModal}
                                            disabled={selectedProductIds.size === 0}
                                            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                        >
                                            <FaSave className="text-xs" /> Save ({selectedProductIds.size})
                                        </button>
                                    </div>
                                </>
                            )}

                            {/* Search & Quick Fill Bar */}
                            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2">
                                <div className="relative flex-1">
                                    <input
                                        type="text"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        placeholder={printMode === 'sheet' ? 'Search products by name or brand...' : `Search ${printMode === 'normal_poster' ? 'products' : 'offer items'}...`}
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl pl-9 pr-8 py-2 text-xs font-bold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                    <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none" />
                                    {searchTerm && (
                                        <button
                                            type="button"
                                            onClick={() => setSearchTerm('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-bold p-1 cursor-pointer"
                                        >
                                            <FaTimes />
                                        </button>
                                    )}
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap justify-between sm:justify-end">
                                    <span className={`text-[11px] px-2.5 py-1.5 rounded-xl font-extrabold border ${
                                        printMode === 'sheet'
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : (selectedProductIds.size === totalRequired ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200')
                                    }`}>
                                        {printMode === 'sheet'
                                            ? `${selectedProductIds.size} Selected (${sheetItemsPerPage}/sheet)`
                                            : `${selectedProductIds.size}/${totalRequired} Selected`}
                                    </span>

                                    <button
                                        type="button"
                                        onClick={printMode === 'sheet' ? autoSelectSheetProducts : autoSelectProducts}
                                        className="text-[11px] bg-white hover:bg-emerald-50 text-emerald-800 font-extrabold px-3 py-1.5 rounded-xl border border-emerald-300 shadow-2xs cursor-pointer transition active:scale-95"
                                    >
                                        ⚡ Auto-fill {printMode === 'sheet' ? sheetItemsPerPage : posterLayout}
                                    </button>

                                    {printMode === 'sheet' && searchTerm && selectableProducts.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={selectVisibleSheetProducts}
                                            className="text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-3 py-1.5 rounded-xl shadow-2xs cursor-pointer transition active:scale-95"
                                        >
                                            + Add Visible ({selectableProducts.length})
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={clearProductSelection}
                                        disabled={selectedProductIds.size === 0}
                                        className="text-[11px] bg-red-50 hover:bg-red-100 text-red-600 font-bold px-3 py-1.5 rounded-xl border border-red-200 cursor-pointer disabled:opacity-40 transition active:scale-95"
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>

                            {/* Selected Items Pills Strip */}
                            {selectedProductIds.size > 0 && (
                                <div className="bg-gray-50 p-2 rounded-xl border border-gray-200 space-y-1">
                                    <div className="flex items-center justify-between text-[10px] font-bold text-gray-600">
                                        <span>Selected ({selectedProductIds.size}) — tap ✕ to remove</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin">
                                        {currentPool.filter(p => selectedProductIds.has(p.id)).map(p => {
                                            const displayPrice = printMode === 'poster'
                                                ? (p.offerPrice || p.price || 0)
                                                : ((p.price !== undefined && p.price !== null && parseFloat(p.price) > 0)
                                                    ? parseFloat(p.price)
                                                    : (parseFloat(p.offerPrice) || parseFloat(p.mrp) || 0));
                                            return (
                                                <div
                                                    key={`sel-chip-${p.id}`}
                                                    className={`flex-shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold select-none border ${
                                                        printMode === 'poster'
                                                            ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                                                            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                                    }`}
                                                >
                                                    <div className="w-4 h-4 bg-white rounded overflow-hidden flex-shrink-0 border border-gray-200">
                                                        <img src={getProxiedImageUrl(p.image)} alt="" className="w-full h-full object-contain" />
                                                    </div>
                                                    <span className="max-w-[110px] truncate leading-tight">{p.name}</span>
                                                    <span className="font-black text-[11px] text-emerald-700">₹{Number(displayPrice).toFixed(0)}</span>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toggleProductSelection(p.id);
                                                        }}
                                                        className="text-gray-500 hover:text-red-600 p-0.5 rounded cursor-pointer transition"
                                                        title="Remove item"
                                                    >
                                                        <FaTimes className="text-[10px]" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Touch-Friendly Horizontal Product Picker */}
                            <div className="flex gap-2.5 overflow-x-auto pb-1.5 scrollbar-thin">
                                {selectableProducts.length === 0 ? (
                                    <div className="w-full text-center py-4 px-3 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                                        <p className="text-xs text-gray-500 font-bold">
                                            No products found matching &quot;{searchTerm}&quot;
                                        </p>
                                        {searchTerm && (
                                            <button
                                                type="button"
                                                onClick={() => setSearchTerm('')}
                                                className="mt-1.5 text-[11px] text-emerald-700 hover:underline font-extrabold cursor-pointer"
                                            >
                                                Clear search
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    selectableProducts.map(p => {
                                        const isSelected = selectedProductIds.has(p.id);
                                        const displayPrice = printMode === 'poster'
                                            ? (p.offerPrice || p.price || 0)
                                            : ((p.price !== undefined && p.price !== null && parseFloat(p.price) > 0)
                                                ? parseFloat(p.price)
                                                : (parseFloat(p.offerPrice) || parseFloat(p.mrp) || 0));
                                        const mrpVal = p.mrp ? parseFloat(p.mrp) : 0;
                                        return (
                                            <div
                                                key={`picker-${p.id}`}
                                                onClick={() => toggleProductSelection(p.id)}
                                                className={`flex-shrink-0 flex items-center gap-2 p-2 rounded-xl border-2 transition-all relative text-left w-48 cursor-pointer select-none ${
                                                    isSelected
                                                        ? (printMode === 'poster' ? 'border-indigo-600 bg-indigo-50/70 shadow-xs' : 'border-emerald-600 bg-emerald-50/80 shadow-xs')
                                                        : 'border-gray-200 bg-white hover:border-gray-300'
                                                }`}
                                            >
                                                <div className="relative w-10 h-10 bg-gray-50 rounded-lg overflow-hidden border border-gray-200 flex-shrink-0">
                                                    <img src={getProxiedImageUrl(p.image)} className="w-full h-full object-contain" alt="" />
                                                </div>
                                                <div className="min-w-0 flex-1 pr-5">
                                                    <p className="text-[11px] font-bold text-gray-900 truncate leading-tight">{p.name}</p>
                                                    <div className="flex items-center gap-1 mt-0.5">
                                                        <span className="text-[11px] text-emerald-700 font-black">₹{Number(displayPrice).toFixed(2)}</span>
                                                        {mrpVal > 0 && mrpVal > parseFloat(displayPrice || 0) && (
                                                            <span className="text-[9px] text-gray-400 line-through">₹{mrpVal}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                {/* Visible Edit Button for Touch Devices */}
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleOpenEditModal(e, p)}
                                                    className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-md bg-gray-100 hover:bg-indigo-100 text-gray-600 hover:text-indigo-700 flex items-center justify-center text-[9px] cursor-pointer border border-gray-200"
                                                    title="Edit image, price & MRP"
                                                >
                                                    <FaPencilAlt />
                                                </button>
                                                {isSelected && (
                                                    <span className={`absolute top-1.5 right-1.5 text-white rounded-full w-4 h-4 flex items-center justify-center text-[8px] font-black shadow-2xs ${printMode === 'poster' ? 'bg-indigo-600' : 'bg-emerald-600'}`}>
                                                        <FaCheck />
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}

                    {/* TAB 2: DESIGN & HEADER */}
                    {activeControlTab === 'design' && (
                        <div className="p-3 sm:p-4 space-y-4">
                            {/* Quick Display Toggles */}
                            <div className="flex flex-wrap items-center gap-2">
                                <label className="flex items-center gap-2 font-bold text-xs text-gray-700 bg-gray-50 border border-gray-200 px-3 py-2 rounded-xl cursor-pointer hover:bg-gray-100 transition select-none">
                                    <input
                                        type="checkbox"
                                        checked={showProductImages}
                                        onChange={(e) => setShowProductImages(e.target.checked)}
                                        className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                                    />
                                    <span>Show Product Images</span>
                                </label>

                                {printMode === 'sheet' && (
                                    <label className="flex items-center gap-2 font-bold text-xs text-gray-700 bg-gray-50 border border-gray-200 px-3 py-2 rounded-xl cursor-pointer hover:bg-gray-100 transition select-none">
                                        <input
                                            type="checkbox"
                                            checked={showBadges}
                                            onChange={(e) => setShowBadges(e.target.checked)}
                                            className="w-4 h-4 text-primary rounded accent-primary cursor-pointer"
                                        />
                                        <span>Show % OFF Badge</span>
                                    </label>
                                )}

                                <div className="inline-flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200 select-none">
                                    <button
                                        type="button"
                                        onClick={() => setShowMrp(true)}
                                        className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                            showMrp ? 'bg-emerald-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                                        }`}
                                    >
                                        Show MRP
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowMrp(false)}
                                        className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                            !showMrp ? 'bg-red-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                                        }`}
                                    >
                                        Hide MRP
                                    </button>
                                </div>
                            </div>

                            {printMode === 'sheet' ? (
                                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={handleLogoUpload}
                                        className="hidden"
                                        id="sheet-logo-file-input"
                                    />
                                    <label
                                        htmlFor="sheet-logo-file-input"
                                        className="bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-2 px-3.5 rounded-xl font-bold text-xs cursor-pointer shadow-2xs transition flex items-center gap-1.5 select-none"
                                    >
                                        <FaImage /> {logoImage ? 'Change Tag Logo' : 'Upload Custom Tag Logo'}
                                    </label>
                                    {logoImage && (
                                        <button
                                            type="button"
                                            onClick={handleRemoveLogo}
                                            className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 py-2 px-3 rounded-xl font-bold text-xs transition cursor-pointer select-none"
                                        >
                                            Reset Logo
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-4 pt-2 border-t border-gray-100">
                                    {/* Banner Type */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                                        <div className="space-y-1">
                                            <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                Banner Option
                                            </label>
                                            <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl">
                                                <button
                                                    type="button"
                                                    onClick={() => setBannerType('text')}
                                                    className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer ${bannerType === 'text' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600'}`}
                                                >
                                                    Custom Text
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setBannerType('image')}
                                                    className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer ${bannerType === 'image' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600'}`}
                                                >
                                                    Image Banner
                                                </button>
                                            </div>
                                        </div>

                                        {bannerType === 'image' && (
                                            <div className="sm:col-span-2 flex items-center gap-2">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleBannerUpload}
                                                    className="hidden"
                                                    id="banner-file-input"
                                                />
                                                <label
                                                    htmlFor="banner-file-input"
                                                    className="flex-1 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-2.5 px-3 rounded-xl font-bold text-xs text-center cursor-pointer transition flex items-center justify-center gap-1.5"
                                                >
                                                    <FaImage /> {bannerImage ? 'Change Banner Image' : 'Upload Poster Banner Image'}
                                                </label>
                                                {bannerImage && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setBannerImage(null)}
                                                        className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 p-2.5 rounded-xl transition cursor-pointer"
                                                        title="Remove Banner"
                                                    >
                                                        <FaTrash className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Custom Text Banner Settings */}
                                    {bannerType === 'text' && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-gray-50/80 p-3 rounded-xl border border-gray-200">
                                            <div>
                                                <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider mb-1">
                                                    Main Header Title
                                                </label>
                                                <textarea
                                                    rows={2}
                                                    value={posterTitle}
                                                    onChange={(e) => setPosterTitle(e.target.value)}
                                                    placeholder={"e.g.\nSPECIAL OFFER"}
                                                    className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black resize-none"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider mb-1">
                                                    Header Font Style
                                                </label>
                                                <select
                                                    value={headerStyle}
                                                    onChange={(e) => setHeaderStyle(e.target.value)}
                                                    className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black cursor-pointer"
                                                >
                                                    <option value="vintage_headline">Line 1 Vintage + Line 2 Headline</option>
                                                    <option value="modern_montserrat">Modern Ultra-Bold (Montserrat)</option>
                                                    <option value="modern_bebas">Modern Tall Headline (Bebas Neue)</option>
                                                    <option value="modern_righteous">Modern Geometric (Righteous)</option>
                                                    <option value="modern_poppins">Modern Heavy (Poppins)</option>
                                                    <option value="modern_oswald">Modern Clean Condensed (Oswald)</option>
                                                    <option value="vintage">Vintage Script (Pacifico)</option>
                                                    <option value="headline">Headline Script (Dancing Script)</option>
                                                    <option value="anton">3D Block Font (Anton)</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider mb-1">
                                                    Header Font Size
                                                </label>
                                                <select
                                                    value={headerFontSize}
                                                    onChange={(e) => setHeaderFontSize(e.target.value)}
                                                    className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black cursor-pointer"
                                                >
                                                    <option value="extra_large">Heavy &amp; Big (Default)</option>
                                                    <option value="huge">Massive / Extra Big</option>
                                                    <option value="large">Large</option>
                                                    <option value="normal">Standard</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider mb-1">
                                                    Header Colors
                                                </label>
                                                <select
                                                    value={headerColorTheme}
                                                    onChange={(e) => setHeaderColorTheme(e.target.value)}
                                                    className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black cursor-pointer"
                                                >
                                                    <option value="brand">Brand (Green &amp; Orange)</option>
                                                    <option value="black_white">Black &amp; White (Contrast)</option>
                                                    <option value="solid_black">Solid Black</option>
                                                    <option value="solid_white">Solid White</option>
                                                    <option value="black_gold">Black &amp; Gold</option>
                                                    <option value="red_yellow">Red &amp; Yellow</option>
                                                    <option value="blue_indigo">Deep Blue &amp; Indigo</option>
                                                    <option value="solid_red">Solid Crimson Red</option>
                                                </select>
                                            </div>
                                            <div>
                                                <div className="flex justify-between items-center mb-1">
                                                    <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                        Offer Validity
                                                    </label>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingHeaderModal(true)}
                                                        className="text-[10px] text-indigo-600 font-extrabold hover:underline cursor-pointer"
                                                    >
                                                        Pick Dates
                                                    </button>
                                                </div>
                                                <input
                                                    type="text"
                                                    value={posterSubtitle}
                                                    onChange={(e) => setPosterSubtitle(e.target.value)}
                                                    placeholder="OFFER VALIDITY..."
                                                    className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Logo, Location, Banner BG & Header Decor */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {bannerType === 'text' && (
                                            <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 space-y-1.5">
                                                <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                    Banner BG Image (Optional)
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        onChange={handleTextBannerBgUpload}
                                                        className="hidden"
                                                        id="text-banner-bg-input"
                                                    />
                                                    <label
                                                        htmlFor="text-banner-bg-input"
                                                        className="flex-1 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-2 rounded-xl font-bold text-xs text-center cursor-pointer transition flex items-center justify-center gap-1.5"
                                                    >
                                                        <FaImage /> {textBannerBgImage ? 'Change BG' : 'Upload BG'}
                                                    </label>
                                                    {textBannerBgImage && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setTextBannerBgImage(null)}
                                                            className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 p-2 rounded-xl transition cursor-pointer"
                                                        >
                                                            <FaTrash className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 space-y-2">
                                            <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                Shop Logo &amp; Location
                                            </label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleLogoUpload}
                                                    className="hidden"
                                                    id="logo-file-input"
                                                />
                                                <label
                                                    htmlFor="logo-file-input"
                                                    className="flex-1 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-2 rounded-xl font-bold text-xs text-center cursor-pointer transition flex items-center justify-center gap-1.5"
                                                >
                                                    <FaImage /> {logoImage ? 'Change Logo' : 'Upload Logo'}
                                                </label>
                                                {logoImage && (
                                                    <button
                                                        type="button"
                                                        onClick={handleRemoveLogo}
                                                        className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 p-2 rounded-xl transition cursor-pointer"
                                                    >
                                                        <FaTrash className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                            <input
                                                type="text"
                                                value={logoLocationText}
                                                onChange={handleLogoLocationChange}
                                                placeholder="Location e.g. KAKKAD"
                                                className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black"
                                            />
                                        </div>

                                        <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 space-y-2">
                                            <label className="block text-[10px] font-extrabold uppercase text-gray-500 tracking-wider">
                                                Header Decoration
                                            </label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleDecorUpload}
                                                    className="hidden"
                                                    id="decor-file-input"
                                                />
                                                <label
                                                    htmlFor="decor-file-input"
                                                    className="flex-1 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-2 rounded-xl font-bold text-xs text-center cursor-pointer transition flex items-center justify-center gap-1.5"
                                                >
                                                    <FaImage /> {decorImage && decorImage !== 'none' ? 'Change' : 'Upload'}
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={handleDeleteDecor}
                                                    disabled={decorImage === 'none'}
                                                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                                                        decorImage === 'none'
                                                            ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                                            : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
                                                    }`}
                                                >
                                                    <FaTrash className="w-3 h-3" /> Hide
                                                </button>
                                            </div>
                                            {decorImage !== null && (
                                                <button
                                                    type="button"
                                                    onClick={handleResetToDefaultDecor}
                                                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
                                                >
                                                    <FaUndo className="w-2.5 h-2.5" /> Restore Default Basket
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 3: EXCEL IMPORT */}
                    {activeControlTab === 'excel' && (
                        <div className="p-3 sm:p-4 space-y-3">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="flex items-start sm:items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                                        <FaFileExcel className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-extrabold text-gray-900">
                                            Upload Excel Price List (Product Name, Price &amp; MRP)
                                        </h2>
                                        <p className="text-xs text-gray-500">
                                            Upload .xlsx, .xls, or .csv to match products and auto-fill prices &amp; MRP.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={handleDownloadExcelSample}
                                        className="bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-300 px-3 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <FaDownload className="w-3 h-3 text-gray-500" /> Sample Excel
                                    </button>

                                    <input
                                        ref={excelFileInputRef}
                                        type="file"
                                        accept=".xlsx, .xls, .csv"
                                        onChange={handleExcelPriceUpload}
                                        className="hidden"
                                        id="print-offer-excel-upload"
                                    />
                                    <label
                                        htmlFor="print-offer-excel-upload"
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl font-extrabold text-xs shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <FaUpload className="w-3 h-3" /> {excelUploadResult ? 'Upload Another' : 'Upload Excel'}
                                    </label>

                                    {excelUploadResult && (
                                        <button
                                            type="button"
                                            onClick={handleClearExcelUpload}
                                            className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-3 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <FaUndo className="w-3 h-3" /> Reset
                                        </button>
                                    )}
                                </div>
                            </div>

                            {excelUploadResult && (
                                <div className="pt-3 border-t border-gray-100 space-y-3">
                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                            <span className="font-extrabold text-gray-800 truncate max-w-[220px]" title={excelUploadResult.fileName}>
                                                📄 {excelUploadResult.fileName}
                                            </span>
                                            <span className="px-2.5 py-0.5 rounded-full font-extrabold bg-emerald-600 text-white flex items-center gap-1">
                                                <FaCheckCircle className="w-3 h-3" /> {excelUploadResult.matched.length} Matched
                                            </span>
                                            {excelUploadResult.unmatched.length > 0 && (
                                                <span className="px-2.5 py-0.5 rounded-full font-extrabold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                                                    <FaExclamationTriangle className="w-3 h-3" /> {excelUploadResult.unmatched.length} Not Matched
                                                </span>
                                            )}
                                            {excelUploadResult.savedToDb && (
                                                <span className="px-2.5 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                                    Saved to Database
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            {printMode !== 'sheet' && excelUploadResult.matched.length > (parseInt(posterLayout) || 0) && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleModeChange('sheet')}
                                                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer"
                                                >
                                                    Open All {excelUploadResult.matched.length} in Tag Sheet
                                                </button>
                                            )}
                                            {excelUploadResult.matched.length > 0 && !excelUploadResult.savedToDb && (
                                                <button
                                                    type="button"
                                                    onClick={handleSaveExcelPricesToDb}
                                                    disabled={savingExcelToDb}
                                                    className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                                >
                                                    <FaSave className="w-3 h-3" /> {savingExcelToDb ? 'Saving...' : 'Save Prices to DB'}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setShowExcelDetails(prev => !prev)}
                                                className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer"
                                            >
                                                {showExcelDetails ? 'Hide Details' : 'View Details'}
                                            </button>
                                        </div>
                                    </div>

                                    {showExcelDetails && (
                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
                                                <div className="px-3 py-2 bg-emerald-50 border-b border-emerald-100 text-xs font-extrabold text-emerald-900 flex justify-between items-center">
                                                    <span>Matched Products ({excelUploadResult.matched.length})</span>
                                                    <span className="text-[10px] font-bold text-emerald-700">New uploaded price</span>
                                                </div>
                                                {excelUploadResult.matched.length === 0 ? (
                                                    <p className="p-3 text-xs text-gray-500">No existing products matched the uploaded names.</p>
                                                ) : (
                                                    <div className="max-h-48 overflow-y-auto divide-y divide-gray-100">
                                                        {excelUploadResult.matched.map((item) => {
                                                            const previousPrice = printMode === 'poster'
                                                                ? (item.oldOfferPrice ?? item.oldPrice)
                                                                : item.oldPrice;
                                                            return (
                                                                <div key={item.productId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                                                    <div className="min-w-0">
                                                                        <p className="font-bold text-gray-900 truncate">{item.productName}</p>
                                                                        {item.excelName.trim().toLowerCase() !== item.productName.trim().toLowerCase() && (
                                                                            <p className="text-[10px] text-gray-400 truncate">Excel: {item.excelName}</p>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                                                                        {item.newMrp !== null && item.newMrp !== undefined && (
                                                                            <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                                                                MRP:{' '}
                                                                                {item.oldMrp !== null && item.oldMrp !== undefined && item.oldMrp !== item.newMrp && (
                                                                                    <span className="text-gray-400 line-through mr-1">₹{Number(item.oldMrp).toFixed(2)}</span>
                                                                                )}
                                                                                ₹{Number(item.newMrp).toFixed(2)}
                                                                            </span>
                                                                        )}
                                                                        <span className="text-gray-400 line-through">₹{Number(previousPrice || 0).toFixed(2)}</span>
                                                                        <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                                                                            ₹{Number(item.newPrice).toFixed(2)}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
                                                <div className="px-3 py-2 bg-amber-50 border-b border-amber-100 text-xs font-extrabold text-amber-900 flex justify-between items-center">
                                                    <span>Unmatched Rows ({excelUploadResult.unmatched.length})</span>
                                                    <span className="text-[10px] font-bold text-amber-700">Tap to create</span>
                                                </div>
                                                {excelUploadResult.unmatched.length === 0 ? (
                                                    <p className="p-3 text-xs text-emerald-700 font-semibold">All rows matched existing catalog products!</p>
                                                ) : (
                                                    <div className="max-h-48 overflow-y-auto divide-y divide-gray-100">
                                                        {excelUploadResult.unmatched.map((item, idx) => (
                                                            <button
                                                                type="button"
                                                                key={`${item.rowNumber}-${idx}`}
                                                                onClick={() => handleOpenCreateFromUnmatched(item, idx)}
                                                                className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-amber-50/70 transition cursor-pointer group"
                                                            >
                                                                <div className="min-w-0">
                                                                    <p className="font-bold text-gray-800 truncate">
                                                                        Row {item.rowNumber}: {item.excelName}
                                                                    </p>
                                                                    <p className="text-[10px] text-amber-700">{item.reason}</p>
                                                                </div>
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    {item.mrp !== null && item.mrp !== undefined && (
                                                                        <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                                                            MRP ₹{Number(item.mrp).toFixed(2)}
                                                                        </span>
                                                                    )}
                                                                    <span className="text-gray-700 font-extrabold">
                                                                        {item.price !== null ? `₹${Number(item.price).toFixed(2)}` : String(item.rawPrice || '-')}
                                                                    </span>
                                                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-extrabold">
                                                                        <FaPlus className="w-2.5 h-2.5" /> Create
                                                                    </span>
                                                                </div>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Preview & Print Toolbar */}
                <div className="bg-white rounded-2xl border border-gray-200 px-3 py-2.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${isPageLandscape ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`}>
                            {isPageLandscape ? '🖼️ A4 Landscape (297×210mm)' : '📄 A4 Portrait (210×297mm)'}
                        </span>

                        <button
                            type="button"
                            onClick={() => setFitPreviewToScreen(prev => !prev)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-200 flex items-center gap-1.5 cursor-pointer transition"
                            title="Toggle between Fit-to-Screen preview and 100% zoom"
                        >
                            {fitPreviewToScreen ? <FaExpand className="w-2.5 h-2.5" /> : <FaCompress className="w-2.5 h-2.5" />}
                            <span>{fitPreviewToScreen ? `Fit (${Math.round(activePreviewScale * 100)}%)` : '100% Zoom'}</span>
                        </button>

                        {isPageLandscape && (
                            <button
                                type="button"
                                onClick={() => setRotateLandscapeForPortraitPrint(prev => !prev)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border flex items-center gap-1.5 cursor-pointer transition ${
                                    rotateLandscapeForPortraitPrint
                                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                                }`}
                                title="Turn ON if your phone/printer forces portrait paper so landscape prints full-page rotated 90° instead of half-page"
                            >
                                <FaSyncAlt className="w-2.5 h-2.5" />
                                <span>
                                    {rotateLandscapeForPortraitPrint ? 'Print: Rotated 90° (Portrait Paper)' : 'Print: Native Landscape'}
                                </span>
                            </button>
                        )}
                    </div>

                    {/* Desktop Action Buttons */}
                    <div className="hidden md:flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleSaveAllAsPng}
                            disabled={saving || !hasActionableSelection}
                            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                        >
                            <FaImage className="w-3.5 h-3.5" />
                            <span>
                                {saving
                                    ? (savingProgress || 'Saving...')
                                    : (printMode === 'sheet' && sheetPagesCount > 1 ? `Save PNG (${sheetPagesCount})` : 'Save PNG')}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={handleDownloadPdf}
                            disabled={saving || !hasActionableSelection}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                        >
                            <FaFilePdf className="w-3.5 h-3.5" />
                            <span>Download A4 PDF</span>
                        </button>
                        <button
                            type="button"
                            onClick={handlePrint}
                            disabled={!hasActionableSelection}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                        >
                            <FaPrint className="w-3.5 h-3.5" />
                            <span>Print</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile-Friendly A4 Printable Preview Wrapper */}
            <div
                ref={previewViewportRef}
                className={`w-full ${activePreviewScale < 1 ? 'overflow-x-hidden' : 'overflow-x-auto'} pb-6 scrollbar-thin px-1 sm:px-2 print:overflow-visible print:m-0 print:p-0`}
            >
                {/* A4 Printable Container */}
                <div
                    id="print-offers-container"
                    className={`mx-auto w-full print:p-0 print:max-w-none ${activePreviewScale < 1 ? 'p-0' : (isPageLandscape ? 'max-w-[297mm] p-2 bg-white' : 'max-w-[210mm] p-2 bg-white')}`}
                >
                
                {(printMode === 'poster' || printMode === 'normal_poster') ? (
                    /* POSTER LAYOUT CONTAINER (PROMOTIONAL OFFERS & NORMAL PRICE POSTERS) */
                    <div
                        className="a4-preview-scaler-outer mx-auto print:m-0"
                        style={activePreviewScale < 1 ? { width: `${scaledA4WidthPx}px`, height: `${scaledA4HeightPx}px`, overflow: 'hidden' } : undefined}
                    >
                        <div
                            className="a4-preview-scaler-inner"
                            style={activePreviewScale < 1 ? { width: `${targetA4WidthPx}px`, height: `${targetA4HeightPx}px`, transform: `scale(${activePreviewScale})`, transformOrigin: 'top left' } : undefined}
                        >
                            <div className="print-page-frame is-last-page">
                                <div 
                                    id={printMode === 'normal_poster' ? "normal-poster-a4-target" : "promotional-poster-a4-target"}
                                    className={`promotional-poster-target w-full mx-auto ${isLandscapePoster ? 'h-[210mm]' : 'h-[297mm]'} flex flex-col justify-between bg-white overflow-hidden select-none border border-gray-200 shadow-sm print:border-none print:shadow-none relative box-border`}
                                    style={{
                                        width: isLandscapePoster ? '297mm' : '210mm',
                                        minWidth: isLandscapePoster ? '297mm' : '210mm',
                                        maxWidth: isLandscapePoster ? '297mm' : '210mm',
                                        height: isLandscapePoster ? '210mm' : '297mm',
                                        minHeight: isLandscapePoster ? '210mm' : '297mm',
                                        maxHeight: isLandscapePoster ? '210mm' : '297mm',
                                        boxSizing: 'border-box'
                                    }}
                                >
                        
                        {/* Top HR Bars (Green 10px & Red 5px with narrow space) */}
                        <div className="w-full flex-shrink-0 flex flex-col gap-[2px] z-20">
                            <div className="w-full h-[10px] bg-[#16a34a]" />
                            <div className="w-full h-[5px] bg-[#e11b22]" />
                        </div>

                        {/* Top Poster Banner */}
                        <div className={`w-full ${isLandscapePoster ? 'h-[45mm]' : 'h-[55mm]'} relative flex-shrink-0 bg-white`}>
                            {bannerType === 'image' && bannerImage ? (
                                <img src={bannerImage} alt="Poster Banner" className="w-full h-full object-cover" />
                            ) : (
                                <div 
                                    className="w-full h-full flex items-center justify-between px-6 relative overflow-hidden"
                                    style={textBannerBgImage ? { 
                                        backgroundImage: `url(${textBannerBgImage})`, 
                                        backgroundPosition: 'center', 
                                        backgroundSize: 'cover' 
                                    } : { 
                                        background: 'radial-gradient(circle, #ffffff 0%, #f0fdf4 100%)' 
                                    }}
                                >
                                    {/* Overlay for legibility if there is a background image */}
                                    {textBannerBgImage && (
                                        <div className="absolute inset-0 bg-black/15 z-0" />
                                    )}
                                    
                                    {/* Left Side: Fruit Basket or Custom Decoration */}
                                    <div className={`${decorImage === 'none' ? 'w-[4%]' : 'w-[23%]'} h-[90%] relative flex-shrink-0 flex items-center justify-start select-none z-10`}>
                                        {decorImage !== 'none' && (
                                            <img 
                                                src={decorImage || "/images/fruit_basket.png"} 
                                                alt="Header Decoration" 
                                                className={`h-full object-contain ${isLandscapePoster ? 'max-h-[41mm]' : 'max-h-[50mm]'} drop-shadow-[0_4px_6px_rgba(0,0,0,0.1)]`}
                                            />
                                        )}
                                    </div>

                                    {/* Center: Title & Validity (Click to edit header text & validity) */}
                                    <div 
                                        onClick={() => setEditingHeaderModal(true)}
                                        className={`flex flex-col items-center justify-center text-center flex-1 ${decorImage === 'none' ? 'max-w-[72%]' : 'max-w-[55%]'} z-10 leading-none group/headerEdit cursor-pointer hover:bg-black/5 p-1 rounded-xl transition relative`}
                                        title="Click to edit Header Text, Fonts & Validity"
                                    >
                                        <div className="absolute -top-2.5 bg-indigo-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-md shadow-md opacity-0 group-hover/headerEdit:opacity-100 transition-opacity print:hidden flex items-center gap-1 pointer-events-none z-30 whitespace-nowrap">
                                            <FaPencilAlt className="text-[8px] text-yellow-300" /> Click to Edit Header Text & Validity
                                        </div>
                                        
                                        {/* Date/Validity on top */}
                                        <div className="text-black font-black text-sm sm:text-base tracking-widest mb-1 font-sans uppercase">
                                            {posterSubtitle}
                                        </div>

                                        {/* Header Title with Custom Fonts (Vintage for Line 1, Headline for Line 2) */}
                                        {(() => {
                                            if (!posterTitle) return null;
                                            const titleLines = posterTitle.includes('\n') 
                                                ? posterTitle.split('\n').map(l => l.trim()).filter(Boolean)
                                                : [posterTitle.trim()];

                                            if (titleLines.length === 0) return null;

                                            return (
                                                <div className="flex flex-col items-center justify-center leading-[0.9] py-1">
                                                    {titleLines.map((lineText, idx) => {
                                                        const isSecondLine = idx === 1;
                                                        const isOdd = idx % 2 === 1;

                                                        let fontStyleClass = 'font-vintage font-bold';
                                                        let fontFamilyStyle = "'Pacifico', cursive";
                                                        let fontWeight = '900';
                                                        let textStroke = '2px #ffffff';
                                                        const fontSize = getPosterHeaderFontSize(lineText, idx, titleLines.length, headerStyle, isLandscapePoster, headerFontSize);

                                                        // 1. Font Family & Weight selection
                                                        if (headerStyle === 'vintage_headline') {
                                                            if (isSecondLine) {
                                                                fontStyleClass = 'font-headline font-bold';
                                                                fontFamilyStyle = "'Dancing Script', cursive";
                                                                fontWeight = '700';
                                                                textStroke = '1.8px #ffffff';
                                                            } else {
                                                                fontStyleClass = 'font-vintage font-bold';
                                                                fontFamilyStyle = "'Pacifico', cursive";
                                                                fontWeight = '900';
                                                                textStroke = '2px #ffffff';
                                                            }
                                                        } else if (headerStyle === 'modern_montserrat') {
                                                            fontStyleClass = 'font-montserrat font-black';
                                                            fontFamilyStyle = "'Montserrat', sans-serif";
                                                            fontWeight = '900';
                                                            textStroke = '2px #ffffff';
                                                        } else if (headerStyle === 'modern_bebas') {
                                                            fontStyleClass = 'font-bebas tracking-wide font-black';
                                                            fontFamilyStyle = "'Bebas Neue', sans-serif";
                                                            fontWeight = '900';
                                                            textStroke = '2px #ffffff';
                                                        } else if (headerStyle === 'modern_righteous') {
                                                            fontStyleClass = 'font-righteous font-black';
                                                            fontFamilyStyle = "'Righteous', cursive";
                                                            fontWeight = '900';
                                                            textStroke = '2px #ffffff';
                                                        } else if (headerStyle === 'modern_poppins') {
                                                            fontStyleClass = 'font-poppins font-black';
                                                            fontFamilyStyle = "'Poppins', sans-serif";
                                                            fontWeight = '800';
                                                            textStroke = '2px #ffffff';
                                                        } else if (headerStyle === 'modern_oswald') {
                                                            fontStyleClass = 'font-oswald font-extrabold tracking-wide';
                                                            fontFamilyStyle = "'Oswald', sans-serif";
                                                            fontWeight = '800';
                                                            textStroke = '2px #ffffff';
                                                        } else if (headerStyle === 'vintage') {
                                                            fontStyleClass = 'font-vintage font-bold';
                                                            fontFamilyStyle = "'Pacifico', cursive";
                                                            fontWeight = '900';
                                                            textStroke = '2px #ffffff';
                                                        } else if (headerStyle === 'headline') {
                                                            fontStyleClass = 'font-headline font-bold';
                                                            fontFamilyStyle = "'Dancing Script', cursive";
                                                            fontWeight = '700';
                                                            textStroke = '1.8px #ffffff';
                                                        } else {
                                                            fontStyleClass = 'font-anton tracking-wide';
                                                            fontFamilyStyle = "'Anton', sans-serif";
                                                            fontWeight = '900';
                                                            textStroke = '2.2px #ffffff';
                                                        }

                                                        // 2. Color Theme Selection & Enhanced 3D Punch
                                                        let textColorClass = 'text-[#16a34a]';
                                                        let shadowClass = 'drop-shadow-[0_4px_0_#15803d] drop-shadow-[0_6px_0_#14532d]';

                                                        if (headerColorTheme === 'black_white') {
                                                            textColorClass = isOdd ? 'text-white' : 'text-black';
                                                            textStroke = isOdd ? '2px #000000' : '2px #ffffff';
                                                            shadowClass = isOdd 
                                                                ? 'drop-shadow-[0_3px_0_#000000] drop-shadow-[0_4px_0_#000000]' 
                                                                : 'drop-shadow-[0_3px_0_#333333] drop-shadow-[0_5px_0_#555555]';
                                                        } else if (headerColorTheme === 'solid_black') {
                                                            textColorClass = 'text-black';
                                                            textStroke = '2px #ffffff';
                                                            shadowClass = 'drop-shadow-[0_3px_0_#222222] drop-shadow-[0_5px_0_#444444]';
                                                        } else if (headerColorTheme === 'solid_white') {
                                                            textColorClass = 'text-white';
                                                            textStroke = '2px #000000';
                                                            shadowClass = 'drop-shadow-[0_3px_0_#000000] drop-shadow-[0_5px_0_#000000]';
                                                        } else if (headerColorTheme === 'black_gold') {
                                                            textColorClass = isOdd ? 'text-[#d97706]' : 'text-black';
                                                            textStroke = '2px #ffffff';
                                                            shadowClass = isOdd ? 'drop-shadow-[0_3px_0_#92400e] drop-shadow-[0_4px_0_#78350f]' : 'drop-shadow-[0_3px_0_#222222] drop-shadow-[0_4px_0_#444444]';
                                                        } else if (headerColorTheme === 'red_yellow') {
                                                            textColorClass = isOdd ? 'text-[#eab308]' : 'text-[#e11b22]';
                                                            textStroke = '2px #ffffff';
                                                            shadowClass = isOdd ? 'drop-shadow-[0_3px_0_#854d0e] drop-shadow-[0_4px_0_#713f12]' : 'drop-shadow-[0_3px_0_#991b1b] drop-shadow-[0_4px_0_#7f1d1d]';
                                                        } else if (headerColorTheme === 'blue_indigo') {
                                                            textColorClass = isOdd ? 'text-[#4338ca]' : 'text-[#1d4ed8]';
                                                            textStroke = '2px #ffffff';
                                                            shadowClass = isOdd ? 'drop-shadow-[0_3px_0_#312e81] drop-shadow-[0_4px_0_#1e1b4b]' : 'drop-shadow-[0_3px_0_#1e40af] drop-shadow-[0_4px_0_#172554]';
                                                        } else if (headerColorTheme === 'solid_red') {
                                                            textColorClass = 'text-[#e11b22]';
                                                            textStroke = '2px #ffffff';
                                                            shadowClass = 'drop-shadow-[0_3px_0_#991b1b] drop-shadow-[0_4px_0_#7f1d1d]';
                                                        } else {
                                                            // Default Brand Colors
                                                            textColorClass = isOdd ? 'text-[#ea580c]' : 'text-[#16a34a]';
                                                            textStroke = '2px #ffffff';
                                                            shadowClass = isOdd 
                                                                ? 'drop-shadow-[0_3px_0_#b45309] drop-shadow-[0_5px_0_#7c2d12]' 
                                                                : 'drop-shadow-[0_4px_0_#15803d] drop-shadow-[0_6px_0_#14532d]';
                                                        }

                                                        return (
                                                            <span 
                                                                key={idx}
                                                                className={`${fontStyleClass} tracking-tight text-center ${textColorClass} filter ${shadowClass} ${idx > 0 ? '-mt-1.5' : ''}`}
                                                                style={{ 
                                                                    fontFamily: fontFamilyStyle,
                                                                    fontSize,
                                                                    fontWeight,
                                                                    WebkitTextStroke: textStroke, 
                                                                    paintOrder: 'stroke fill',
                                                                }}
                                                            >
                                                                {lineText}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })()}
                                    </div>

                                    {/* Right Side: Logo Box */}
                                    <div className="w-[22%] h-[90%] relative flex-shrink-0 flex items-center justify-end z-10 select-none">
                                        <div className={`w-[110px] ${isLandscapePoster ? 'h-[40mm]' : 'h-[48mm]'} bg-white border border-gray-200 rounded-2xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] flex flex-col items-center justify-between p-2 pb-2.5 text-center`}>
                                            {logoImage ? (
                                                <div className="flex-1 flex items-center justify-center w-full min-h-0">
                                                    <img src={logoImage} className="max-w-full max-h-[85%] object-contain" alt="Logo" />
                                                </div>
                                            ) : (
                                                <div className="flex-1 flex items-center justify-center w-full min-h-0">
                                                    <img src="/images/big_save_smile_logo.png" className="max-w-full max-h-[85%] object-contain" alt="BIG SAVE Smile Logo" />
                                                </div>
                                            )}
                                            
                                            {/* Tagline / Subtitle */}
                                            <div className="w-full">
                                                <div className="bg-blue-600 text-white text-[6px] font-black uppercase py-0.5 rounded tracking-wide leading-none select-none mb-1">
                                                    Save More Live Better
                                                </div>
                                                <div className="text-[9px] font-black text-gray-800 tracking-wider leading-none uppercase">
                                                    {logoLocationText || 'KAKKAD'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Poster Grid of Cards */}
                        <div 
                            className={`grid ${getPosterGridColsClass(posterLayout, isLandscapePoster)} flex-grow animate-fadeIn bg-white`}
                        >
                            {paddedProducts.map((product, index) => {
                                const isPlaceholder = product.isPlaceholder;
                                const isNormalPoster = printMode === 'normal_poster';
                                const mrpVal = product.mrp ? parseFloat(product.mrp) : 0;
                                const sellingPrice = isNormalPoster 
                                    ? (product.price ? parseFloat(product.price) : 0) 
                                    : (product.offerPrice ? parseFloat(product.offerPrice) : 0);

                                const savingsVal = (mrpVal > 0 ? mrpVal : 0) - sellingPrice;
                                const savings = isNaN(savingsVal) ? "0" : savingsVal.toFixed(0);
                                const hasSavings = mrpVal > 0 && savingsVal > 0;
                                const discountPercent = hasSavings ? Math.round((savingsVal / mrpVal) * 100) : 0;

                                return (
                                    <div
                                        key={product.id}
                                        id={`offer-card-${product.id}`}
                                        className="p-2 flex flex-col items-center justify-between text-center relative overflow-hidden bg-transparent group"
                                        style={{ height: posterCardHeight }}
                                    >
                                        {isPlaceholder ? (
                                            /* Placeholder Card */
                                            <div className="w-full h-full flex flex-col items-center justify-center border border-dashed border-gray-300 rounded-2xl bg-gray-50/50 p-4">
                                                <p className="text-gray-400 font-bold text-xs uppercase tracking-wider">{isNormalPoster ? 'Empty Product Slot' : 'Empty Offer Slot'}</p>
                                                <p className="text-[10px] text-gray-400 mt-1">Select a product to fill this poster position.</p>
                                            </div>
                                        ) : (
                                            /* Active Card */
                                            <>
                                                {/* Top Badges Bar (MRP & Save % OFF) */}
                                                <div 
                                                    className="absolute z-[10] flex items-center justify-center gap-2 pointer-events-none"
                                                    style={{
                                                        top: '12px',
                                                        left: '50%',
                                                        transform: 'translateX(-50%)',
                                                        width: 'max-content',
                                                        maxWidth: '95%'
                                                    }}
                                                >
                                                    {/* MRP Badge */}
                                                    {showMrp && mrpVal > 0 && mrpVal > sellingPrice ? (
                                                        <div 
                                                            className="bg-[#ffff00] text-black border-none font-extrabold uppercase px-2 py-0.5 tracking-wide line-through whitespace-nowrap pointer-events-auto shrink-0"
                                                            style={{ 
                                                                fontSize: getDiscountFontSize(posterLayout, isLandscapePoster),
                                                                fontFamily: 'var(--font-sans), sans-serif',
                                                                textDecorationColor: '#000000',
                                                                lineHeight: '1.1'
                                                            }}
                                                        >
                                                            MRP {mrpVal.toFixed(2)}
                                                        </div>
                                                    ) : null}

                                                    {/* Save Badge */}
                                                    {hasSavings ? (
                                                        <div 
                                                            className="bg-[#e11b22] text-white font-extrabold uppercase px-2 py-0.5 rounded tracking-wide shadow-sm whitespace-nowrap pointer-events-auto shrink-0"
                                                            style={{ 
                                                                fontSize: getDiscountFontSize(posterLayout, isLandscapePoster),
                                                                fontFamily: 'var(--font-sans), sans-serif',
                                                                lineHeight: '1.1'
                                                            }}
                                                        >
                                                            {discountPercent}% OFF
                                                        </div>
                                                    ) : null}
                                                </div>

                                                {/* Image Wrapper (Click image to edit image, price & MRP) */}
                                                {showProductImages && (
                                                    <div 
                                                        onClick={(e) => handleOpenEditModal(e, product)}
                                                        className="absolute inset-0 z-[1] flex items-center justify-center bg-transparent p-2.5 box-border cursor-pointer group/img"
                                                        title="Click product image to edit image, price & MRP"
                                                    >
                                                        <img
                                                            src={getProxiedImageUrl(product.image)}
                                                            alt={product.name}
                                                            className="max-w-[85%] max-h-[85%] object-contain animate-fadeIn transition-transform group-hover/img:scale-105"
                                                            referrerPolicy="no-referrer"
                                                        />
                                                        <div className="absolute top-2 left-2 bg-black/65 text-white text-[9px] font-bold px-2 py-0.5 rounded-md opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center gap-1 print:hidden pointer-events-none shadow-md z-[5]">
                                                            <FaPencilAlt className="text-[8px] text-yellow-300" /> Edit Image / Price / MRP
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Red circular price badge overlapping the image (Click to edit price) */}
                                                {(() => {
                                                    const { size, rupeeSize, integerSize, decimalSize, rightOffset, topOffset } = getPosterBadgeStyle(posterLayout, isLandscapePoster);
                                                    const priceVal = sellingPrice;
                                                    const isInteger = priceVal % 1 === 0;
                                                    const integerPart = Math.floor(priceVal).toString();
                                                    const decimalPart = isInteger ? '' : (priceVal % 1).toFixed(2).substring(1); // e.g. ".90"

                                                    return (
                                                        <div 
                                                            onClick={(e) => handleOpenEditModal(e, product)}
                                                            className="absolute z-[15] rounded-full bg-[#e11b22] text-white flex items-center justify-center font-anton border-2 border-white shadow-[0_4px_6px_rgba(0,0,0,0.15)] select-none cursor-pointer hover:scale-105 transition-transform"
                                                            style={{
                                                                width: `${size}px`,
                                                                height: `${size}px`,
                                                                right: rightOffset,
                                                                top: topOffset,
                                                                transform: 'translateY(-20%)',
                                                            }}
                                                            title="Click price badge to edit Price & MRP"
                                                        >
                                                            <div className="relative w-full h-full flex items-center justify-center">
                                                                {/* Rupee Symbol */}
                                                                <span 
                                                                    className="absolute font-sans font-bold leading-none"
                                                                    style={{
                                                                        fontSize: `${rupeeSize}px`,
                                                                        top: decimalPart ? '18%' : '26%',
                                                                        left: '12%',
                                                                    }}
                                                                >
                                                                    ₹
                                                                </span>
                                                                
                                                                {/* Integer Part */}
                                                                <span 
                                                                    className="font-normal leading-none tracking-tighter"
                                                                    style={{
                                                                        fontSize: `${integerPart.length >= 3 ? integerSize * 0.8 : integerSize}px`,
                                                                        marginLeft: '12%',
                                                                        marginRight: decimalPart ? '22%' : '0%',
                                                                    }}
                                                                >
                                                                    {integerPart}
                                                                </span>

                                                                {/* Decimal Part */}
                                                                {decimalPart && (
                                                                    <span 
                                                                        className="absolute font-bold leading-none"
                                                                        style={{
                                                                            fontSize: `${decimalSize}px`,
                                                                            top: '20%',
                                                                            right: '10%',
                                                                        }}
                                                                    >
                                                                        {decimalPart}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })()}

                                                {/* Card Details Block (Click title or unit to edit) */}
                                                <div 
                                                    onClick={(e) => handleOpenEditModal(e, product)}
                                                    className="absolute bottom-2 left-0 right-0 z-[10] px-2 text-center cursor-pointer group/title"
                                                    title="Click title to edit Product Name, Unit & Details"
                                                >
                                                    <h2 
                                                        className="font-extrabold tracking-tight text-black leading-none text-center group-hover/title:text-indigo-700 transition-colors" 
                                                        style={{ 
                                                            ...getPosterDynamicTitleStyle(product.name, posterLayout, isLandscapePoster),
                                                            fontFamily: 'var(--font-sans), sans-serif'
                                                        }}
                                                    >
                                                        {product.name}
                                                    </h2>
                                                    {product.unit && (
                                                        <div 
                                                            className="text-blue-800 font-extrabold text-xs uppercase mt-0.5 text-center"
                                                            style={{
                                                                WebkitTextStroke: '0.8px #ffffff',
                                                                paintOrder: 'stroke fill',
                                                                textShadow: '0px 0px 4px #ffffff, 0px 0px 4px #ffffff'
                                                            }}
                                                        >
                                                            / {product.unit.toUpperCase()}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Individual Save as PNG Button */}
                                                <button
                                                    data-html2canvas-ignore
                                                    onClick={() => handleSaveCardAsPng(product.id, product.name)}
                                                    disabled={saving}
                                                    className="absolute bottom-2 right-2 z-[20] bg-indigo-600 hover:bg-indigo-800 text-white text-[9px] font-bold py-1 px-2.5 rounded-lg shadow-md opacity-0 group-hover:opacity-100 transition-opacity print:hidden cursor-pointer disabled:opacity-50"
                                                >
                                                    Save PNG
                                                </button>
                                            </>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* Poster Footer Bar */}
                        <div className="w-full bg-[#143d1a] text-white flex flex-col items-center justify-center p-3 select-none flex-shrink-0 leading-tight">
                            <p className="text-[7.5px] font-medium text-gray-100 opacity-90 mb-1 text-center font-sans">
                                *T&C Apply. Purchase limit may apply. Bulk purchase not allowed for promotional items. Offer valid while stock lasts.
                            </p>
                            <div className="w-full flex items-center justify-between px-6 text-[10px] sm:text-[11.5px] font-black tracking-wider uppercase text-yellow-300 font-sans">
                                <div>
                                    FREE HOME DELIVERY <span className="text-white text-[8px] font-bold opacity-90">(Order Before 11 am)</span>
                                </div>
                                <div>
                                    PURCHASE ABOVE 800 <span className="text-white text-[8px] font-bold opacity-90">with in 5 km</span>
                                </div>
                                <div>
                                    SK arcade, Kakkad <span className="text-white font-bold ml-1">82828 93434</span>
                                </div>
                            </div>
                        </div>

                        {/* Bottom HR Bars (Green 10px & Red 5px with narrow space) */}
                        <div className="w-full flex-shrink-0 flex flex-col gap-[2px] z-20">
                            <div className="w-full h-[10px] bg-[#16a34a]" />
                            <div className="w-full h-[5px] bg-[#e11b22]" />
                        </div>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    /* STANDARD TAG SHEETS CONTAINER (Like Uploaded Tags with Border & Normal Editable Price) */
                    <div className="w-full flex flex-col gap-6 print:gap-0">
                        {(() => {
                            const sheetConfig = getSheetLayoutConfig(layout);
                            const isSheetLandscape = sheetConfig.isLandscape;
                            const itemsPerPage = sheetConfig.itemsPerPage;
                            const gridColsClass = sheetConfig.gridColsClass;
                            
                            // Pool: prioritize normalProducts with normal prices, fallback to products
                            const pool = normalProducts.length > 0 ? normalProducts : products;
                            const hasSelection = selectedProductIds.size > 0;
                            // When showSelectedOnly is true (default when tags selected), render selected tags
                            // CRUCIAL: Do NOT filter sheet by searchTerm! searchTerm only filters the Tag Picker tray.
                            const sourcePool = sortByExcelOrder(
                                (showSelectedOnly || hasSelection)
                                    ? pool.filter(p => selectedProductIds.has(p.id))
                                    : pool
                            );

                            const sheetProducts = [...sourcePool];
                            const remainder = sheetProducts.length % itemsPerPage;
                            if (remainder !== 0) {
                                const padCount = itemsPerPage - remainder;
                                for (let i = 0; i < padCount; i++) {
                                    sheetProducts.push({
                                        id: `sheet-placeholder-${i}`,
                                        isPlaceholder: true,
                                        name: 'Placeholder'
                                    });
                                }
                            }

                            // Chunk products into pages/sheets
                            const pages = [];
                            for (let i = 0; i < sheetProducts.length; i += itemsPerPage) {
                                pages.push(sheetProducts.slice(i, i + itemsPerPage));
                            }

                            if (pages.length === 0 || sourcePool.length === 0) {
                                return (
                                    <div className="bg-white p-8 sm:p-12 rounded-2xl border border-gray-200 text-center space-y-4 my-6 shadow-sm">
                                        <div className="text-4xl">🏷️</div>
                                        <h3 className="text-base font-extrabold text-gray-800">
                                            No Tags Selected Yet
                                        </h3>
                                        <p className="text-xs text-gray-500 max-w-md mx-auto">
                                            Tap any product in the Tag Picker Tray above to select tags for your sheet, or click Auto-fill to load {itemsPerPage} tags immediately.
                                        </p>
                                        <div className="flex justify-center gap-3 flex-wrap">
                                            {pool.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={autoSelectSheetProducts}
                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold transition shadow-sm cursor-pointer active:scale-95"
                                                >
                                                    ⚡ Auto-fill {itemsPerPage} Tags
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setShowSelectedOnly(false)}
                                                className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2.5 rounded-xl text-xs font-bold transition border border-gray-300 cursor-pointer active:scale-95"
                                            >
                                                Show All Catalog Tags ({pool.length})
                                            </button>
                                        </div>
                                    </div>
                                );
                            }

                            return pages.map((pageProducts, pageIdx) => (
                                <div 
                                    key={`sheet-page-wrapper-${pageIdx}`}
                                    className="sheet-page-wrapper w-full flex flex-col items-center mb-6 print:mb-0"
                                >
                                    {/* Page Action Bar on Screen */}
                                    <div 
                                        data-html2canvas-ignore
                                        className="w-full flex items-center justify-between bg-slate-100 border border-slate-300 px-3 py-1.5 rounded-t-xl text-xs font-bold text-slate-700 print:hidden select-none shadow-xs mb-1"
                                        style={activePreviewScale < 1 ? { width: `${scaledA4WidthPx}px`, maxWidth: '100%' } : {
                                            width: isSheetLandscape ? '297mm' : '210mm',
                                            maxWidth: isSheetLandscape ? '297mm' : '210mm'
                                        }}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="bg-emerald-600 text-white px-2 py-0.5 rounded text-[10px] font-black uppercase">
                                                Sheet {pageIdx + 1} / {pages.length}
                                            </span>
                                            <span className="text-gray-600 text-[11px] font-semibold">
                                                ({pageProducts.filter(p => !p.isPlaceholder).length} {pageProducts.filter(p => !p.isPlaceholder).length === 1 ? 'tag' : 'tags'})
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleSavePageAsPng(pageIdx, pages.length)}
                                            disabled={saving}
                                            className="bg-purple-600 hover:bg-purple-700 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 shadow-xs cursor-pointer disabled:opacity-50"
                                            title={`Save only Sheet ${pageIdx + 1} as PNG`}
                                        >
                                            <span>💾</span>
                                            <span>Save Sheet {pageIdx + 1}</span>
                                        </button>
                                    </div>

                                    {/* Printable A4 Sheet (Auto-scaled on mobile) */}
                                    <div
                                        className="a4-preview-scaler-outer mx-auto print:m-0"
                                        style={activePreviewScale < 1 ? { width: `${scaledA4WidthPx}px`, height: `${scaledA4HeightPx}px`, overflow: 'hidden' } : undefined}
                                    >
                                        <div
                                            className="a4-preview-scaler-inner"
                                            style={activePreviewScale < 1 ? { width: `${targetA4WidthPx}px`, height: `${targetA4HeightPx}px`, transform: `scale(${activePreviewScale})`, transformOrigin: 'top left' } : undefined}
                                        >
                                            <div className={`print-page-frame ${pageIdx === pages.length - 1 ? 'is-last-page' : ''}`}>
                                                <div 
                                                    id={`sheet-page-${pageIdx}`}
                                                    className="sheet-page w-full flex flex-col justify-between bg-white overflow-hidden shadow-sm print:shadow-none border border-gray-200 print:border-none relative box-border mx-auto"
                                                    style={{
                                                        width: isSheetLandscape ? '297mm' : '210mm',
                                                        minWidth: isSheetLandscape ? '297mm' : '210mm',
                                                        maxWidth: isSheetLandscape ? '297mm' : '210mm',
                                                        height: isSheetLandscape ? '210mm' : '297mm',
                                                        minHeight: isSheetLandscape ? '210mm' : '297mm',
                                                        maxHeight: isSheetLandscape ? '210mm' : '297mm',
                                                        padding: '3mm 4mm 2mm 4mm',
                                                        boxSizing: 'border-box'
                                                    }}
                                                >
                                    {/* Sheet Grid with Dotted/Dashed Cutting Guidelines */}
                                    <div 
                                        className={`grid gap-0 print:gap-0 flex-grow ${gridColsClass}`}
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: `repeat(${sheetConfig.cols}, 1fr)`,
                                            gridTemplateRows: `repeat(${sheetConfig.rows}, 1fr)`,
                                            height: 'calc(100% - 6mm)',
                                            width: '100%',
                                            boxSizing: 'border-box'
                                        }}
                                    >
                                        {pageProducts.map((product) => {
                                            const isPlaceholder = product.isPlaceholder;
                                            const isSelected = !isPlaceholder && selectedProductIds.has(product.id);
                                            const isHorizontalTag = sheetConfig.isHorizontalTag;
                                            const mrpVal = (product.mrp !== undefined && product.mrp !== null && parseFloat(product.mrp) > 0)
                                                ? parseFloat(product.mrp)
                                                : 0;
                                            const sellingPrice = (product.price !== undefined && product.price !== null && parseFloat(product.price) > 0)
                                                ? parseFloat(product.price)
                                                : ((product.offerPrice !== undefined && product.offerPrice !== null && parseFloat(product.offerPrice) > 0)
                                                    ? parseFloat(product.offerPrice)
                                                    : (parseFloat(product.mrp) || 0));
                                            const discountAmount = mrpVal > sellingPrice ? (mrpVal - sellingPrice) : 0;
                                            const discountPercent = (mrpVal > 0 && mrpVal > sellingPrice) 
                                                ? Math.round(((mrpVal - sellingPrice) / mrpVal) * 100) 
                                                : 0;

                                            return (
                                                <div
                                                    key={product.id}
                                                    className="sheet-tag-cell p-[2.5px] w-full h-full border border-dashed border-gray-400 print:border-gray-400 box-border overflow-hidden"
                                                    style={{ minHeight: 0, minWidth: 0, height: '100%', width: '100%', boxSizing: 'border-box' }}
                                                >
                                                    <div
                                                        id={`offer-card-${product.id}`}
                                                        onClick={(e) => handleOpenEditModal(e, product)}
                                                        className="sheet-tag-card relative overflow-hidden bg-white border-2 border-black flex box-border cursor-pointer group select-none transition-all hover:bg-gray-50/50"
                                                        style={{
                                                            border: '2px solid #000000',
                                                            minHeight: 0,
                                                            minWidth: 0,
                                                            height: '100%',
                                                            width: '100%',
                                                            boxSizing: 'border-box'
                                                        }}
                                                        title={isPlaceholder ? '' : 'Click to edit Product Price, Name, Unit & Image'}
                                                    >
                                                        {isPlaceholder ? (
                                                            /* Empty placeholder cell with border to maintain print shape for trimming */
                                                            <div className="w-full h-full bg-white flex items-center justify-center text-gray-300 text-sm font-bold">
                                                                +
                                                            </div>
                                                        ) : (
                                                            /* Active standard tag card like uploaded tags with border and heavy font */
                                                            <>
                                                                {/* Screen-only Selection Outline & Tint */}
                                                                {isSelected && (
                                                                    <div 
                                                                        data-html2canvas-ignore
                                                                        className="absolute inset-0 border-4 border-emerald-500 bg-emerald-500/[0.06] pointer-events-none z-[15] print:hidden"
                                                                    />
                                                                )}

                                                                {isHorizontalTag ? (
                                                                    /* HORIZONTAL TAG LAYOUT (1x1, 1x3 & 2x2: Left Image, Right Logo + Title + Massive Price) */
                                                                    <div className={`w-full h-full flex flex-row items-center relative z-10 ${layout === 'landscape_1' ? 'px-5 py-4' : 'px-1 py-1'}`}>
                                                                        {/* Left: Product Image */}
                                                                        {showProductImages && (
                                                                            <div className={`w-[42%] sm:w-[45%] h-full flex items-center justify-center relative overflow-hidden shrink-0 z-0 ${layout === 'landscape_1' ? 'p-4' : 'p-1.5'}`}>
                                                                                <img
                                                                                    src={getProxiedImageUrl(product.image)}
                                                                                    alt={product.name}
                                                                                    className="max-w-[95%] max-h-[92%] object-contain"
                                                                                    referrerPolicy="no-referrer"
                                                                                />
                                                                            </div>
                                                                        )}

                                                                        {/* Right / Center: Logo, Title, Price */}
                                                                        <div className={`${showProductImages ? `w-[58%] sm:w-[55%] justify-between ${layout === 'landscape_1' ? 'py-4 px-3' : 'py-1.5 px-1'}` : `w-full justify-center ${layout === 'landscape_1' ? 'gap-4 py-6 px-6' : 'gap-2 sm:gap-3 py-2 px-3'}`} h-full flex flex-col items-center text-center box-border min-w-0 relative z-10`}>
                                                                            {/* Top: BIG SAVE Smile Logo */}
                                                                            <div className="w-full flex flex-col items-center justify-center shrink-0 pt-0.5">
                                                                                <img
                                                                                    src={logoImage || "/images/big_save_smile_logo.png"}
                                                                                    alt="BIG SAVE Smile Logo"
                                                                                    style={getSheetLogoStyle(layout, showProductImages)}
                                                                                />
                                                                                {((showMrp && mrpVal > 0) || (showBadges && discountPercent > 0)) && (
                                                                                    <div className={`${layout === 'landscape_1' ? 'mt-1.5 text-xl gap-3' : 'mt-0.5 text-xs gap-1.5'} font-black text-black uppercase tracking-tight flex items-center justify-center`}>
                                                                                        {showMrp && mrpVal > 0 && (
                                                                                            <>
                                                                                                <span>MRP </span>
                                                                                                <span className="line-through decoration-red-600 decoration-2">₹{mrpVal.toFixed(2)}</span>
                                                                                            </>
                                                                                        )}
                                                                                        {showBadges && discountPercent > 0 && (
                                                                                            <span className="text-red-600 font-black">{discountPercent}% OFF</span>
                                                                                        )}
                                                                                    </div>
                                                                                )}
                                                                            </div>

                                                                            {/* Middle: Product Title */}
                                                                            <div className={`flex items-center justify-center w-full px-1 min-h-0 ${showProductImages ? 'flex-1 my-auto' : 'my-1 sm:my-2'}`}>
                                                                                <h2 
                                                                                    className="font-black leading-tight tracking-tight text-center uppercase"
                                                                                    style={getDynamicTitleStyle(product.name, layout)}
                                                                                >
                                                                                    {product.name}
                                                                                </h2>
                                                                            </div>

                                                                            {/* Bottom: Normal Price & Unit (e.g. 45.00 / KG) */}
                                                                            <div className={`flex items-baseline justify-center w-full whitespace-nowrap shrink-0 ${showProductImages ? 'mt-auto pt-0.5' : 'pt-0.5'}`}>
                                                                                <span style={getDynamicPriceStyle(sellingPrice, layout)}>
                                                                                    ₹{Number(sellingPrice || 0).toFixed(2)}
                                                                                </span>
                                                                                <span className="ml-1" style={getDynamicUnitStyle(layout)}>
                                                                                    / {(product.unit || 'KG').toUpperCase()}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    ) : (
                                                                        /* VERTICAL TAG LAYOUT (2x1, 3x4 Portrait, 3x5, 3x2, 4x3, 4x4: Top Logo, Title, Center Image, Bottom Price) */
                                                                        <div className={`w-full h-full flex flex-col ${showProductImages ? 'justify-between' : 'justify-center gap-1.5 sm:gap-2.5 my-auto'} items-center text-center ${layout === 'landscape_2' ? 'p-3 sm:p-4' : 'p-1.5 sm:p-2'} box-border relative overflow-hidden z-10`}>
                                                                            {/* Top: BIG SAVE Smile Logo */}
                                                                            <div className="w-full flex flex-col items-center justify-center shrink-0 relative z-10 pt-0.5">
                                                                                <img
                                                                                    src={logoImage || "/images/big_save_smile_logo.png"}
                                                                                    alt="BIG SAVE Smile Logo"
                                                                                    style={getSheetLogoStyle(layout, showProductImages)}
                                                                                />
                                                                                {((showMrp && mrpVal > 0) || (showBadges && discountPercent > 0)) && (
                                                                                    <div className={`${layout === 'landscape_2' ? 'mt-1 text-base gap-2' : 'mt-0.5 text-[10px] gap-1'} font-black text-black uppercase tracking-tight flex items-center justify-center`}>
                                                                                        {showMrp && mrpVal > 0 && (
                                                                                            <>
                                                                                                <span>MRP </span>
                                                                                                <span className="line-through decoration-red-600 decoration-1.5">₹{mrpVal.toFixed(2)}</span>
                                                                                            </>
                                                                                        )}
                                                                                        {showBadges && discountPercent > 0 && (
                                                                                            <span className="text-red-600 font-black">{discountPercent}% OFF</span>
                                                                                        )}
                                                                                    </div>
                                                                                )}
                                                                            </div>

                                                                            {/* Upper Middle: Product Title */}
                                                                            <div className={`w-full shrink-0 px-1 relative z-10 ${showProductImages ? 'my-0.5' : 'my-1'}`}>
                                                                                <h2 
                                                                                    className="font-black leading-tight tracking-tight text-center uppercase"
                                                                                    style={getDynamicTitleStyle(product.name, layout)}
                                                                                >
                                                                                    {product.name}
                                                                                </h2>
                                                                            </div>

                                                                            {/* Center: Product Image */}
                                                                            {showProductImages && (
                                                                                <div className="flex-1 w-full min-h-0 flex items-center justify-center p-0.5 relative overflow-hidden z-0 my-0.5">
                                                                                    <img
                                                                                        src={getProxiedImageUrl(product.image)}
                                                                                        alt={product.name}
                                                                                        className="max-w-[95%] max-h-[95%] object-contain relative z-0"
                                                                                        referrerPolicy="no-referrer"
                                                                                    />
                                                                                </div>
                                                                            )}

                                                                            {/* Bottom: Normal Price & Unit (e.g. 15.90 / KG) */}
                                                                            <div className={`flex items-baseline justify-center w-full whitespace-nowrap shrink-0 relative z-10 ${showProductImages ? 'mt-auto pt-0.5' : 'pt-0.5'}`}>
                                                                                <span style={getDynamicPriceStyle(sellingPrice, layout)}>
                                                                                    ₹{Number(sellingPrice || 0).toFixed(2)}
                                                                                </span>
                                                                                <span className="ml-1" style={getDynamicUnitStyle(layout)}>
                                                                                    / {(product.unit || 'KG').toUpperCase()}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {/* Select Tag Button / Badge */}
                                                                    <button
                                                                        type="button"
                                                                        data-html2canvas-ignore
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            toggleProductSelection(product.id);
                                                                        }}
                                                                        className={`absolute bottom-1 left-1 z-30 print:hidden transition-all flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer shadow-sm text-[10px] font-bold select-none ${
                                                                            isSelected 
                                                                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs' 
                                                                                : 'bg-white hover:bg-emerald-50 text-gray-700 border border-gray-300 hover:border-emerald-500'
                                                                        }`}
                                                                        title={isSelected ? "Click to deselect tag" : "Click to select tag"}
                                                                    >
                                                                        {isSelected ? (
                                                                            <>
                                                                                <FaCheck className="text-[8px]" />
                                                                                <span>Selected</span>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <span className="text-[11px] font-bold text-gray-400 leading-none">+</span>
                                                                                <span>Select</span>
                                                                            </>
                                                                        )}
                                                                    </button>

                                                                    {/* Hover indicator for click-to-edit */}
                                                                    <div 
                                                                        data-html2canvas-ignore
                                                                        className="absolute bottom-6 left-1 z-20 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 print:hidden pointer-events-none shadow"
                                                                    >
                                                                        <FaPencilAlt className="text-[8px] text-yellow-300" /> Edit Price
                                                                    </div>

                                                                    {/* Individual Save as PNG Button */}
                                                                    <button
                                                                        data-html2canvas-ignore
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleSaveCardAsPng(product.id, product.name);
                                                                        }}
                                                                        disabled={saving}
                                                                        className="absolute bottom-1 right-1 z-[20] bg-indigo-600 hover:bg-indigo-700 text-white text-[9px] font-bold py-0.5 px-1.5 rounded shadow opacity-0 group-hover:opacity-100 transition-opacity print:hidden cursor-pointer disabled:opacity-50"
                                                                        title="Save this single tag as PNG"
                                                                    >
                                                                        Save PNG
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* Sheet Footer matching uploaded tag sheet */}
                                        <footer className="w-full h-[5mm] shrink-0 flex justify-between items-center text-[9px] text-gray-500 font-medium select-none z-10 px-1 pt-1 border-t border-gray-100 print:border-none">
                                            <span>SMILE Supermarket</span>
                                            <span>
                                                {isSheetLandscape ? 'A4 Landscape Sheet' : 'A4 Portrait Sheet'} ({pageIdx + 1} of {pages.length}) | {sheetConfig.footerLabel} | 300 DPI Print Quality
                                            </span>
                                        </footer>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ));
                        })()}
                    </div>
                )}
            </div>
            </div>

            {/* Sticky Mobile Bottom Action Bar */}
            <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 px-3 py-2.5 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] print:hidden">
                <div className="grid grid-cols-3 gap-2 max-w-lg mx-auto">
                    <button
                        type="button"
                        onClick={handleSaveAllAsPng}
                        disabled={saving || !hasActionableSelection}
                        className="bg-purple-600 hover:bg-purple-700 text-white py-2.5 px-2 rounded-xl font-extrabold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                        <FaImage className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{saving ? (savingProgress || 'Saving...') : 'PNG'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleDownloadPdf}
                        disabled={saving || !hasActionableSelection}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-2 rounded-xl font-extrabold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                        <FaFilePdf className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">A4 PDF</span>
                    </button>
                    <button
                        type="button"
                        onClick={handlePrint}
                        disabled={!hasActionableSelection}
                        className="bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-2 rounded-xl font-extrabold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                        <FaPrint className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Print</span>
                    </button>
                </div>
            </div>
            {/* Quick Edit Header Modal */}
            {editingHeaderModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-3 sm:p-4 animate-fadeIn print:hidden">
                    <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-gray-200 space-y-4 animate-scaleUp max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center border-b border-gray-200 pb-3">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
                                    <FaPencilAlt className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-gray-900 leading-tight">Edit Header Text</h3>
                                    <p className="text-xs text-indigo-600 font-bold">Customize Poster Title, Fonts & Validity</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setEditingHeaderModal(false)}
                                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition cursor-pointer"
                            >
                                <FaTimes className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-[11px] font-extrabold uppercase text-gray-600 tracking-wider mb-1">
                                    Thick Main Header (Title)
                                </label>
                                <textarea
                                    rows={3}
                                    value={posterTitle}
                                    onChange={(e) => setPosterTitle(e.target.value)}
                                    placeholder={"e.g.\nSMILE\nHYPERMARKET"}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-black resize-none focus:bg-white focus:ring-2 focus:ring-indigo-500"
                                />
                                <p className="text-[10px] text-gray-400 mt-0.5">Line 1 uses Vintage font, Line 2 uses Headline font. Press Enter for line breaks.</p>
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase text-gray-600 tracking-wider mb-1">
                                    Header Font Style
                                </label>
                                <select
                                    value={headerStyle}
                                    onChange={(e) => setHeaderStyle(e.target.value)}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-black cursor-pointer"
                                >
                                    <option value="vintage_headline">Line 1 Vintage + Line 2 Headline</option>
                                    <option value="modern_montserrat">Modern Ultra-Bold (Montserrat)</option>
                                    <option value="modern_bebas">Modern Tall Headline (Bebas Neue)</option>
                                    <option value="modern_righteous">Modern Geometric (Righteous)</option>
                                    <option value="modern_poppins">Modern Heavy (Poppins)</option>
                                    <option value="modern_oswald">Modern Clean Condensed (Oswald)</option>
                                    <option value="vintage">Vintage Script (Pacifico)</option>
                                    <option value="headline">Headline Script (Dancing Script)</option>
                                    <option value="anton">3D Block Font (Anton)</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase text-gray-600 tracking-wider mb-1">
                                    Header Font Size
                                </label>
                                <select
                                    value={headerFontSize}
                                    onChange={(e) => setHeaderFontSize(e.target.value)}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-black cursor-pointer"
                                >
                                    <option value="extra_large">Heavy & Big (Default)</option>
                                    <option value="huge">Massive / Extra Big</option>
                                    <option value="large">Large</option>
                                    <option value="normal">Standard</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase text-gray-600 tracking-wider mb-1">
                                    Header Font Colors
                                </label>
                                <select
                                    value={headerColorTheme}
                                    onChange={(e) => setHeaderColorTheme(e.target.value)}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-black cursor-pointer"
                                >
                                    <option value="brand">Brand Colors (Green & Orange)</option>
                                    <option value="black_white">Black & White (High Contrast)</option>
                                    <option value="solid_black">Solid Black</option>
                                    <option value="solid_white">Solid White</option>
                                    <option value="black_gold">Black & Gold</option>
                                    <option value="red_yellow">Red & Yellow</option>
                                    <option value="blue_indigo">Deep Blue & Indigo</option>
                                    <option value="solid_red">Solid Crimson Red</option>
                                </select>
                            </div>

                            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3.5 space-y-3">
                                <label className="block text-[11px] font-extrabold uppercase text-gray-700 tracking-wider">
                                    Offer Duration / Validity (Auto-Dates & Editable)
                                </label>

                                {/* Date Pickers for Start & End */}
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1">
                                            Start Date
                                        </label>
                                        <input
                                            type="date"
                                            value={validityStartDate}
                                            onChange={(e) => handleValidityDatesChange(e.target.value, validityEndDate)}
                                            className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1">
                                            End Date
                                        </label>
                                        <input
                                            type="date"
                                            value={validityEndDate}
                                            onChange={(e) => handleValidityDatesChange(validityStartDate, e.target.value)}
                                            className="w-full bg-white border border-gray-300 rounded-xl p-2 text-xs font-bold text-black focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                                        />
                                    </div>
                                </div>

                                {/* Quick Presets */}
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mr-1">Quick:</span>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset(6)}
                                        className="text-[10px] bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-bold px-2 py-1 rounded-lg transition cursor-pointer shadow-2xs"
                                    >
                                        7 Days (Week)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset(2)}
                                        className="text-[10px] bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-bold px-2 py-1 rounded-lg transition cursor-pointer shadow-2xs"
                                    >
                                        Weekend (3 Days)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset(0)}
                                        className="text-[10px] bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-bold px-2 py-1 rounded-lg transition cursor-pointer shadow-2xs"
                                    >
                                        Today Only
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset(13)}
                                        className="text-[10px] bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-bold px-2 py-1 rounded-lg transition cursor-pointer shadow-2xs"
                                    >
                                        14 Days
                                    </button>
                                </div>

                                {/* Printed Poster Subtitle Text (Fully Editable) */}
                                <div>
                                    <label className="block text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1">
                                        Printed Header Text (Directly Editable)
                                    </label>
                                    <input
                                        type="text"
                                        value={posterSubtitle}
                                        onChange={(e) => setPosterSubtitle(e.target.value)}
                                        placeholder="e.g. OFFER VALIDITY: 16TH TO 22ND NOVEMBER"
                                        className="w-full bg-white border border-gray-300 rounded-xl p-2.5 text-xs font-black text-black tracking-wider focus:ring-2 focus:ring-indigo-500 uppercase"
                                    />
                                    <p className="text-[9px] text-gray-400 mt-1">Selecting dates auto-fills this text, or you can manually type any custom text.</p>
                                </div>
                            </div>
                        </div>

                        <div className="pt-2 flex justify-end">
                            <button
                                onClick={() => setEditingHeaderModal(false)}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 px-6 rounded-xl shadow-md transition cursor-pointer"
                            >
                                Save Changes
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Create New Product from Unmatched Excel Item Modal */}
            {creatingFromUnmatched && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-3 sm:p-4 animate-fadeIn print:hidden">
                    <form
                        onSubmit={handleCreateProductFromUnmatched}
                        className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-gray-200 space-y-4 animate-scaleUp"
                    >
                        <div className="flex justify-between items-start border-b border-gray-200 pb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                                    <FaPlus className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-gray-900 leading-tight">
                                        Create New Product
                                    </h3>
                                    <p className="text-xs text-amber-700 font-bold mt-0.5">
                                        From Excel Row {creatingFromUnmatched.rowNumber} — saves to catalog &amp; displays in print view
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCreatingFromUnmatched(null)}
                                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition cursor-pointer"
                            >
                                <FaTimes className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-3.5 max-h-[65vh] overflow-y-auto pr-1">
                            <div>
                                <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">
                                    Product Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={newProdName}
                                    onChange={(e) => setNewProdName(e.target.value)}
                                    placeholder="Enter product name..."
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                />
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">
                                        Price (₹) <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required={printMode !== 'poster'}
                                        value={newProdPrice}
                                        onChange={(e) => setNewProdPrice(e.target.value)}
                                        placeholder="e.g. 99"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-sm font-bold text-emerald-700 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">
                                        MRP (₹)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={newProdMrp}
                                        onChange={(e) => setNewProdMrp(e.target.value)}
                                        placeholder="Optional"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-sm font-bold text-gray-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                </div>
                                <div className="col-span-2 sm:col-span-1">
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">
                                        Offer Price (₹)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={newProdOfferPrice}
                                        onChange={(e) => setNewProdOfferPrice(e.target.value)}
                                        placeholder="Optional"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-sm font-bold text-indigo-700 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">Unit</label>
                                    <input
                                        type="text"
                                        value={newProdUnit}
                                        onChange={(e) => setNewProdUnit(e.target.value)}
                                        placeholder="e.g. 1 KG"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">Stock</label>
                                    <input
                                        type="number"
                                        value={newProdStock}
                                        onChange={(e) => setNewProdStock(e.target.value)}
                                        placeholder="0"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">Brand</label>
                                    <input
                                        type="text"
                                        value={newProdBrand}
                                        onChange={(e) => setNewProdBrand(e.target.value)}
                                        placeholder="Optional"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                    />
                                </div>
                            </div>

                            {/* Categories */}
                            {categories && categories.length > 0 && (
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1.5">
                                        Categories (Optional)
                                    </label>
                                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-gray-50 border border-gray-200 rounded-xl">
                                        {categories.map((cat) => {
                                            const catVal = cat.value || cat.name;
                                            const selected = newProdCategories.includes(catVal);
                                            return (
                                                <button
                                                    type="button"
                                                    key={cat.id || catVal}
                                                    onClick={() => toggleNewProdCategory(catVal)}
                                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                                        selected
                                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                                            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                                                    }`}
                                                >
                                                    {cat.name || catVal}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Product Image */}
                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="block text-[11px] font-extrabold uppercase text-gray-600 tracking-wider">Product Image (Optional)</label>
                                    {newProdImage && (
                                        <button
                                            type="button"
                                            onClick={() => setNewProdImage('')}
                                            className="text-[10px] text-red-600 hover:text-red-800 font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                            <FaTrash className="w-2.5 h-2.5" /> Clear
                                        </button>
                                    )}
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="w-14 h-14 rounded-xl bg-white border border-gray-300 overflow-hidden flex-shrink-0 flex items-center justify-center">
                                        <img src={getProxiedImageUrl(newProdImage)} alt="" className="w-full h-full object-contain p-1" />
                                    </div>
                                    <div className="flex-1 space-y-1.5 min-w-0">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => readImageFileAsDataUrl(e.target.files?.[0], setNewProdImage)}
                                            className="hidden"
                                            id="create-unmatched-image-input"
                                        />
                                        <label
                                            htmlFor="create-unmatched-image-input"
                                            className="w-full bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-1.5 px-3 rounded-lg font-bold text-xs text-center cursor-pointer transition flex items-center justify-center gap-1.5"
                                        >
                                            <FaImage className="text-xs" /> Upload Image
                                        </label>
                                        <input
                                            type="text"
                                            value={newProdImage}
                                            onChange={(e) => setNewProdImage(getDirectDriveLink(e.target.value))}
                                            placeholder="Or paste Google Drive / Image URL"
                                            className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-medium text-gray-800 placeholder-gray-400 focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">Description (Optional)</label>
                                <textarea
                                    rows={2}
                                    value={newProdDescription}
                                    onChange={(e) => setNewProdDescription(e.target.value)}
                                    placeholder="Optional product description..."
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2 text-xs font-medium text-gray-900 resize-none focus:outline-none focus:border-emerald-500 focus:bg-white"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
                            <button
                                type="button"
                                onClick={() => setCreatingFromUnmatched(null)}
                                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={creatingProduct}
                                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold text-xs shadow-md transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                            >
                                <FaPlus className="w-3 h-3" /> {creatingProduct ? 'Creating...' : 'Create & Display Product'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Quick Edit Price, MRP & Image Modal */}
            {editingProduct && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-3 sm:p-4 animate-fadeIn print:hidden">
                    <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-gray-200 space-y-4 sm:space-y-5 animate-scaleUp">
                        <div className="flex justify-between items-start border-b border-gray-200 pb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
                                    <img src={getProxiedImageUrl(editImage)} className="w-full h-full object-contain p-0.5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-gray-900 leading-tight line-clamp-1">{editingProduct.name}</h3>
                                    <p className="text-xs text-indigo-600 font-bold mt-0.5">
                                        {printMode === 'sheet' ? 'Edit Tag Price, Name, Unit & Image' : 'Edit Poster Image, Price & MRP'}
                                    </p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setEditingProduct(null)}
                                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition cursor-pointer"
                            >
                                <FaTimes className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                            {/* Edit Product Title / Name */}
                            <div>
                                <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">Product Title / Name</label>
                                <input
                                    type="text"
                                    value={editName}
                                    onChange={(e) => setEditName(e.target.value)}
                                    placeholder="Enter product title..."
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
                                />
                            </div>

                            {/* Edit Product Unit */}
                            <div>
                                <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1">Product Unit</label>
                                <input
                                    type="text"
                                    value={editUnit}
                                    onChange={(e) => setEditUnit(e.target.value)}
                                    placeholder="e.g. 1 KG, 500 GM, 1 PC"
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
                                />
                            </div>

                            {/* Edit Product Image Section */}
                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <label className="block text-[11px] font-extrabold uppercase text-gray-600 tracking-wider">Product Image</label>
                                    {editImage && (
                                        <button
                                            type="button"
                                            onClick={() => setEditImage('')}
                                            className="text-[10px] text-red-600 hover:text-red-800 font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                            <FaTrash className="w-2.5 h-2.5" /> Clear Image
                                        </button>
                                    )}
                                </div>

                                <div className="flex items-center gap-3">
                                    <div className="w-16 h-16 rounded-xl bg-white border border-gray-300 overflow-hidden flex-shrink-0 flex items-center justify-center relative shadow-xs">
                                        <img src={getProxiedImageUrl(editImage)} className="w-full h-full object-contain p-1" />
                                    </div>
                                    <div className="flex-1 space-y-1.5 min-w-0">
                                        {/* Upload from Local Device / Drive File */}
                                        <div className="flex items-center gap-2">
                                            <input 
                                                type="file" 
                                                accept="image/*" 
                                                onChange={handleEditImageUpload}
                                                className="hidden" 
                                                id="edit-product-file-input"
                                            />
                                            <label 
                                                htmlFor="edit-product-file-input" 
                                                className="w-full bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 py-1.5 px-3 rounded-lg font-bold text-xs text-center cursor-pointer shadow-xs transition flex items-center justify-center gap-1.5"
                                                title="Upload image from your local drive/device (Temporary for poster or saved to DB)"
                                            >
                                                <FaImage className="text-xs" /> Upload from Computer / My Drive
                                            </label>
                                        </div>
                                        {/* Google Drive or Web Image URL */}
                                        <div>
                                            <input
                                                type="text"
                                                value={editImage}
                                                onChange={handleEditImageUrlChange}
                                                placeholder="Or paste Google Drive share link / Image URL"
                                                className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-medium text-gray-800 placeholder-gray-400 focus:outline-none focus:border-indigo-500"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <p className="text-[10px] text-gray-500 font-medium leading-tight">
                                    💡 <strong className="text-gray-700">Temporary:</strong> Upload from computer/drive for current poster. <strong className="text-gray-700">Permanent:</strong> Paste Google Drive share link & check &quot;Also update in Database&quot; below.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1.5">MRP (₹)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={editMrp}
                                        onChange={(e) => setEditMrp(e.target.value)}
                                        placeholder="e.g. 150"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-sm font-bold text-gray-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1.5">Normal Price (₹)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={editPrice}
                                        onChange={(e) => setEditPrice(e.target.value)}
                                        placeholder="e.g. 120"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-sm font-bold text-gray-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
                                    />
                                </div>
                            </div>

                            {printMode === 'poster' && (
                                <div>
                                    <label className="block text-xs font-extrabold uppercase text-gray-600 mb-1.5">Offer Price (₹)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={editOfferPrice}
                                        onChange={(e) => setEditOfferPrice(e.target.value)}
                                        placeholder="e.g. 99"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl p-2.5 text-sm font-bold text-indigo-700 focus:outline-none focus:border-indigo-500 focus:bg-white"
                                    />
                                </div>
                            )}

                            {/* Calculation Preview Pill */}
                            {(() => {
                                const mrpNum = parseFloat(editMrp) || 0;
                                const priceNum = printMode === 'poster' ? (parseFloat(editOfferPrice) || 0) : (parseFloat(editPrice) || 0);
                                const diff = mrpNum - priceNum;
                                const offPercent = mrpNum > 0 && diff > 0 ? Math.round((diff / mrpNum) * 100) : 0;

                                return (
                                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex justify-between items-center text-xs">
                                        <span className="font-bold text-emerald-800">
                                            {printMode === 'sheet' ? 'Tag Display Price:' : 'Poster Card Preview:'}
                                        </span>
                                        <span className="font-extrabold text-emerald-900">
                                            {printMode === 'sheet' ? (
                                                `₹${Number(editPrice || 0).toFixed(2)} / ${(editUnit || 'KG').toUpperCase()}`
                                            ) : (
                                                mrpNum > 0 && diff > 0 ? `Save ₹${diff.toFixed(2)} (${offPercent}% OFF)` : `Selling Price: ₹${priceNum.toFixed(2)}`
                                            )}
                                        </span>
                                    </div>
                                );
                            })()}

                            {/* Save to Firestore Checkbox */}
                            <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer pt-1">
                                <input
                                    type="checkbox"
                                    checked={saveToDb}
                                    onChange={(e) => setSaveToDb(e.target.checked)}
                                    className="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500"
                                />
                                <span>Also update in Database permanently (keeps until next change)</span>
                            </label>
                        </div>

                        <div className="flex gap-2 justify-between items-center pt-2 border-t border-gray-200">
                            <button
                                type="button"
                                onClick={handleDeleteProductFromDb}
                                disabled={deletingProduct || savingPrice}
                                className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                                title="Permanently delete this product from database"
                            >
                                <FaTrash className="w-3 h-3 text-red-500" /> {deletingProduct ? 'Deleting...' : 'Delete from DB'}
                            </button>

                            <div className="flex gap-2 items-center">
                                <button
                                    type="button"
                                    onClick={() => setEditingProduct(null)}
                                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSavePriceEdit}
                                    disabled={savingPrice || deletingProduct}
                                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
                                >
                                    {savingPrice ? 'Saving...' : 'Apply Changes'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Save Selection Preset Modal */}
            {savingPresetModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl p-5 max-w-sm w-full shadow-2xl border border-gray-200 space-y-4 animate-in fade-in zoom-in duration-150">
                        <div className="flex justify-between items-center border-b pb-2">
                            <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
                                <FaBookmark className="text-emerald-600" /> Save Selection Preset
                            </h3>
                            <button
                                onClick={() => setSavingPresetModal(false)}
                                className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
                            >
                                <FaTimes />
                            </button>
                        </div>
                        
                        <form onSubmit={handleSaveCurrentSelection} className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Selection Preset Name
                                </label>
                                <input
                                    type="text"
                                    value={presetNameInput}
                                    onChange={(e) => setPresetNameInput(e.target.value)}
                                    placeholder="e.g. selection_1, selection_2..."
                                    className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    autoFocus
                                />
                                <p className="text-[11px] text-gray-500 mt-1.5">
                                    Saves {selectedProductIds.size} selected items in {printMode === 'sheet' ? `Standard Tag Sheet (${layout})` : (printMode === 'normal_poster' ? `Normal Price Poster (${posterLayout}-Grid)` : `Promotional Offer Poster (${posterLayout}-Grid)`)}.
                                </p>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setSavingPresetModal(false)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md cursor-pointer"
                                >
                                    Save Preset
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
