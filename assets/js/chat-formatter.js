"use strict";

/* =====================================================
   EDUTRACK - ĐỊNH DẠNG MARKDOWN & LATEX AN TOÀN CHO CHAT
   Render bằng DOM API (createElement / createTextNode),
   không dùng innerHTML để tránh XSS.
   ===================================================== */

(function (globalScope) {
    const LATEX_SYMBOLS = {
        "\\approx": "≈",
        "\\rightarrow": "→",
        "\\to": "→",
        "\\leftarrow": "←",
        "\\leftrightarrow": "↔",
        "\\Rightarrow": "⇒",
        "\\Leftarrow": "⇐",
        "\\Leftrightarrow": "⇔",
        "\\times": "×",
        "\\cdot": "·",
        "\\div": "÷",
        "\\pm": "±",
        "\\mp": "∓",
        "\\leq": "≤",
        "\\le": "≤",
        "\\geq": "≥",
        "\\ge": "≥",
        "\\neq": "≠",
        "\\ne": "≠",
        "\\equiv": "≡",
        "\\infty": "∞",
        "\\sum": "∑",
        "\\prod": "∏",
        "\\sqrt": "√",
        "\\alpha": "α",
        "\\beta": "β",
        "\\gamma": "γ",
        "\\delta": "δ",
        "\\Delta": "Δ",
        "\\theta": "θ",
        "\\lambda": "λ",
        "\\mu": "μ",
        "\\pi": "π",
        "\\sigma": "σ",
        "\\Sigma": "∑",
        "\\phi": "φ",
        "\\omega": "ω",
        "\\%": "%",
        "\\$": "$"
    };

    const LATEX_STRIP_COMMANDS = new Set([
        "\\left",
        "\\right",
        "\\displaystyle",
        "\\textstyle",
        "\\limits"
    ]);

    const LATEX_TEXT_WRAPPERS = new Set([
        "\\text",
        "\\textrm",
        "\\mathrm",
        "\\operatorname",
        "\\mathsf",
        "\\mathit"
    ]);

    const LATEX_BOLD_WRAPPERS = new Set([
        "\\mathbf",
        "\\textbf",
        "\\boldsymbol",
        "\\bm"
    ]);

    function readBracedGroup(text, startIndex) {
        if (text[startIndex] !== "{") return null;
        let depth = 0;
        for (let i = startIndex; i < text.length; i++) {
            if (text[i] === "\\" && i + 1 < text.length) {
                i++;
                continue;
            }
            if (text[i] === "{") {
                depth++;
            } else if (text[i] === "}") {
                depth--;
                if (depth === 0) {
                    return {
                        content: text.slice(startIndex + 1, i),
                        endIndex: i + 1
                    };
                }
            }
        }
        return null;
    }

    function readMathAtom(text, startIndex) {
        if (startIndex >= text.length) return null;
        if (text[startIndex] === "{") {
            return readBracedGroup(text, startIndex);
        }
        const match = text.slice(startIndex).match(/^(\\[A-Za-z]+|[A-Za-z0-9.]+)/);
        if (!match) return null;
        return {
            content: match[1],
            endIndex: startIndex + match[1].length
        };
    }

    function isSimpleMathTerm(expr) {
        return /^[A-Za-z0-9.,]+$/.test(expr.trim());
    }

    function simplifyLatexString(expr) {
        let out = "";
        let i = 0;
        while (i < expr.length) {
            if (expr.startsWith("\\frac", i) && !/[A-Za-z]/.test(expr[i + 5] || "")) {
                let cursor = i + 5;
                while (cursor < expr.length && expr[cursor] === " ") cursor++;
                const num = readBracedGroup(expr, cursor);
                if (num) {
                    cursor = num.endIndex;
                    while (cursor < expr.length && expr[cursor] === " ") cursor++;
                    const den = readBracedGroup(expr, cursor);
                    if (den) {
                        const n = simplifyLatexString(num.content).trim();
                        const d = simplifyLatexString(den.content).trim();
                        const left = isSimpleMathTerm(n) ? n : `(${n})`;
                        const right = isSimpleMathTerm(d) ? d : `(${d})`;
                        out += `${left} / ${right}`;
                        i = den.endIndex;
                        continue;
                    }
                }
            }

            if (expr.startsWith("\\sqrt", i) && !/[A-Za-z]/.test(expr[i + 5] || "")) {
                let cursor = i + 5;
                while (cursor < expr.length && expr[cursor] === " ") cursor++;
                const arg = readBracedGroup(expr, cursor);
                if (arg) {
                    out += `√(${simplifyLatexString(arg.content).trim()})`;
                    i = arg.endIndex;
                    continue;
                }
            }

            const cmdMatch = expr.slice(i).match(/^(\\[A-Za-z]+|\\[,;:! %$])/);
            if (cmdMatch) {
                const cmd = cmdMatch[1];
                if (LATEX_STRIP_COMMANDS.has(cmd)) {
                    i += cmd.length;
                    continue;
                }
                if (cmd === "\\," || cmd === "\\;" || cmd === "\\:" || cmd === "\\ ") {
                    out += " ";
                    i += cmd.length;
                    continue;
                }
                if (cmd === "\\!") {
                    i += cmd.length;
                    continue;
                }
                if (cmd === "\\quad" || cmd === "\\qquad") {
                    out += "  ";
                    i += cmd.length;
                    continue;
                }
                if (LATEX_TEXT_WRAPPERS.has(cmd)) {
                    let cursor = i + cmd.length;
                    while (cursor < expr.length && expr[cursor] === " ") cursor++;
                    const group = readBracedGroup(expr, cursor);
                    if (group) {
                        out += simplifyLatexString(group.content);
                        i = group.endIndex;
                        continue;
                    }
                }
                if (LATEX_SYMBOLS[cmd]) {
                    out += LATEX_SYMBOLS[cmd];
                    i += cmd.length;
                    continue;
                }
            }

            out += expr[i];
            i++;
        }
        return out.replace(/\s{2,}/g, " ");
    }

    function hasTopLevelOperator(expr) {
        let depth = 0;
        for (let i = 0; i < expr.length; i++) {
            if (expr[i] === "{") depth++;
            else if (expr[i] === "}") depth--;
            else if (depth === 0 && /[+\-*/=<>]/.test(expr[i])) return true;
        }
        return false;
    }

    function appendMathNodes(doc, parent, rawMath) {
        let i = 0;
        let buffer = "";

        const flushBuffer = () => {
            if (!buffer) return;
            parent.appendChild(doc.createTextNode(simplifyLatexString(buffer)));
            buffer = "";
        };

        while (i < rawMath.length) {
            // \frac{a}{b} handled cleanly with brace balancing
            if (rawMath.startsWith("\\frac", i) && !/[A-Za-z]/.test(rawMath[i + 5] || "")) {
                let cursor = i + 5;
                while (cursor < rawMath.length && rawMath[cursor] === " ") cursor++;
                const num = readBracedGroup(rawMath, cursor);
                if (num) {
                    cursor = num.endIndex;
                    while (cursor < rawMath.length && rawMath[cursor] === " ") cursor++;
                    const den = readBracedGroup(rawMath, cursor);
                    if (den) {
                        flushBuffer();
                        const fracSpan = doc.createElement("span");
                        fracSpan.className = "et-chat-math-frac";
                        const numText = num.content.trim();
                        const denText = den.content.trim();
                        const wrapNum = hasTopLevelOperator(numText);
                        const wrapDen = hasTopLevelOperator(denText);
                        if (wrapNum) fracSpan.appendChild(doc.createTextNode("("));
                        appendMathNodes(doc, fracSpan, numText);
                        if (wrapNum) fracSpan.appendChild(doc.createTextNode(")"));
                        fracSpan.appendChild(doc.createTextNode(" / "));
                        if (wrapDen) fracSpan.appendChild(doc.createTextNode("("));
                        appendMathNodes(doc, fracSpan, denText);
                        if (wrapDen) fracSpan.appendChild(doc.createTextNode(")"));
                        parent.appendChild(fracSpan);
                        i = den.endIndex;
                        continue;
                    }
                }
            }

            // \sqrt{x}
            if (rawMath.startsWith("\\sqrt", i) && !/[A-Za-z]/.test(rawMath[i + 5] || "")) {
                let cursor = i + 5;
                while (cursor < rawMath.length && rawMath[cursor] === " ") cursor++;
                const arg = readBracedGroup(rawMath, cursor);
                if (arg) {
                    flushBuffer();
                    parent.appendChild(doc.createTextNode("√("));
                    appendMathNodes(doc, parent, arg.content.trim());
                    parent.appendChild(doc.createTextNode(")"));
                    i = arg.endIndex;
                    continue;
                }
            }

            // Text / bold math wrappers: \text{...}, \mathbf{...}, etc.
            const cmdMatch = rawMath.slice(i).match(/^(\\[A-Za-z]+)/);
            if (cmdMatch && (LATEX_BOLD_WRAPPERS.has(cmdMatch[1]) || LATEX_TEXT_WRAPPERS.has(cmdMatch[1]))) {
                const isBold = LATEX_BOLD_WRAPPERS.has(cmdMatch[1]);
                let cursor = i + cmdMatch[1].length;
                while (cursor < rawMath.length && rawMath[cursor] === " ") cursor++;
                const group = readBracedGroup(rawMath, cursor);
                if (group) {
                    flushBuffer();
                    if (isBold) {
                        const strong = doc.createElement("strong");
                        appendMathNodes(doc, strong, group.content);
                        parent.appendChild(strong);
                    } else {
                        appendMathNodes(doc, parent, group.content);
                    }
                    i = group.endIndex;
                    continue;
                }
            }

            // Superscripts / subscripts: ^2, ^{n}, _1, _{i}
            if ((rawMath[i] === "^" || rawMath[i] === "_") && i + 1 < rawMath.length) {
                const atom = readMathAtom(rawMath, i + 1);
                if (atom) {
                    flushBuffer();
                    const tag = doc.createElement(rawMath[i] === "^" ? "sup" : "sub");
                    appendMathNodes(doc, tag, atom.content);
                    parent.appendChild(tag);
                    i = atom.endIndex;
                    continue;
                }
            }

            if (rawMath[i] === "{" || rawMath[i] === "}") {
                // Unwrap stray grouping braces that are not part of a command
                i++;
                continue;
            }

            buffer += rawMath[i];
            i++;
        }

        flushBuffer();
    }

    function createMathNode(doc, expr, isBlock) {
        const node = doc.createElement(isBlock ? "div" : "span");
        node.className = isBlock ? "et-chat-math-block" : "et-chat-math";
        appendMathNodes(doc, node, expr.trim());
        return node;
    }

    function isSafeLinkUrl(rawUrl) {
        const value = String(rawUrl || "").trim();
        if (!value) return false;
        if (/^https?:\/\//i.test(value)) return true;
        if (/^(?:pages\/|\.\.?\/)?[A-Za-z0-9_./-]+\.html(?:[?#][A-Za-z0-9_=&%./-]*)?$/.test(value)) {
            return true;
        }
        return false;
    }

    function readMarkdownLink(text, startIndex) {
        if (text[startIndex] !== "[") return null;
        const closeBracket = text.indexOf("]", startIndex + 1);
        if (closeBracket === -1 || text[closeBracket + 1] !== "(") return null;
        let depth = 0;
        for (let i = closeBracket + 1; i < text.length; i++) {
            if (text[i] === "\n") return null;
            if (text[i] === "(") depth++;
            else if (text[i] === ")") {
                depth--;
                if (depth === 0) {
                    return {
                        label: text.slice(startIndex + 1, closeBracket),
                        url: text.slice(closeBracket + 2, i),
                        endIndex: i + 1
                    };
                }
            }
        }
        return null;
    }

    function findClosingDollar(text, startIndex) {
        for (let i = startIndex; i < text.length; i++) {
            if (text[i] === "\\" && i + 1 < text.length) {
                i++;
                continue;
            }
            if (text[i] === "\n") return -1;
            if (text[i] === "$" && text[i + 1] !== "$") {
                if (i > startIndex && text[i - 1] !== " ") {
                    return i;
                }
                return -1;
            }
        }
        return -1;
    }

    function appendInlineNodes(doc, parent, text) {
        let i = 0;
        let plain = "";

        const flushPlain = () => {
            if (!plain) return;
            parent.appendChild(doc.createTextNode(plain));
            plain = "";
        };

        while (i < text.length) {
            // 1. Backslash escapes (\*, \_, \$, \`, \\)
            if (text[i] === "\\" && i + 1 < text.length && /[\\*_`$~[\]]/.test(text[i + 1])) {
                plain += text[i + 1];
                i += 2;
                continue;
            }

            // 2. Inline LaTeX \( ... \)
            if (text.startsWith("\\(", i)) {
                const closeIdx = text.indexOf("\\)", i + 2);
                if (closeIdx !== -1) {
                    flushPlain();
                    parent.appendChild(createMathNode(doc, text.slice(i + 2, closeIdx), false));
                    i = closeIdx + 2;
                    continue;
                }
            }

            // 3. Inline LaTeX $...$
            if (text[i] === "$" && text[i + 1] !== "$" && text[i + 1] && text[i + 1] !== " ") {
                const closeIdx = findClosingDollar(text, i + 1);
                if (closeIdx !== -1) {
                    const expr = text.slice(i + 1, closeIdx);
                    flushPlain();
                    parent.appendChild(createMathNode(doc, expr, false));
                    i = closeIdx + 1;
                    continue;
                }
            }

            // 4. Inline code `...`
            if (text[i] === "`") {
                const closeIdx = text.indexOf("`", i + 1);
                if (closeIdx !== -1 && closeIdx > i + 1) {
                    flushPlain();
                    const code = doc.createElement("code");
                    code.className = "et-chat-code";
                    code.textContent = text.slice(i + 1, closeIdx);
                    parent.appendChild(code);
                    i = closeIdx + 1;
                    continue;
                }
            }

            // 5. Links [label](url)
            if (text[i] === "[") {
                const link = readMarkdownLink(text, i);
                if (link) {
                    flushPlain();
                    if (isSafeLinkUrl(link.url)) {
                        const anchor = doc.createElement("a");
                        anchor.className = "et-chat-link";
                        anchor.href = link.url.trim();
                        if (/^https?:\/\//i.test(link.url.trim())) {
                            anchor.target = "_blank";
                            anchor.rel = "noopener noreferrer";
                        }
                        appendInlineNodes(doc, anchor, link.label);
                        parent.appendChild(anchor);
                    } else {
                        appendInlineNodes(doc, parent, link.label);
                    }
                    i = link.endIndex;
                    continue;
                }
            }

            // 6. Bold + italic ***...*** or ___...___
            if (text.startsWith("***", i) || text.startsWith("___", i)) {
                const marker = text.slice(i, i + 3);
                const closeIdx = text.indexOf(marker, i + 3);
                if (closeIdx !== -1 && closeIdx > i + 3) {
                    flushPlain();
                    const strong = doc.createElement("strong");
                    const em = doc.createElement("em");
                    appendInlineNodes(doc, em, text.slice(i + 3, closeIdx));
                    strong.appendChild(em);
                    parent.appendChild(strong);
                    i = closeIdx + 3;
                    continue;
                }
            }

            // 7. Bold **...** or __...__
            if (text.startsWith("**", i) || text.startsWith("__", i)) {
                const marker = text.slice(i, i + 2);
                const closeIdx = text.indexOf(marker, i + 2);
                if (closeIdx !== -1 && closeIdx > i + 2) {
                    flushPlain();
                    const strong = doc.createElement("strong");
                    appendInlineNodes(doc, strong, text.slice(i + 2, closeIdx));
                    parent.appendChild(strong);
                    i = closeIdx + 2;
                    continue;
                }
            }

            // 8. Italic *...* (not starting with space) or _..._ (at word boundaries)
            if (text[i] === "*" && text[i + 1] && text[i + 1] !== " " && text[i + 1] !== "*") {
                const closeIdx = findClosingEmphasis(text, i + 1, "*");
                if (closeIdx !== -1) {
                    flushPlain();
                    const em = doc.createElement("em");
                    appendInlineNodes(doc, em, text.slice(i + 1, closeIdx));
                    parent.appendChild(em);
                    i = closeIdx + 1;
                    continue;
                }
            }

            if (
                text[i] === "_" &&
                (i === 0 || !/[A-Za-z0-9]/.test(text[i - 1])) &&
                text[i + 1] &&
                text[i + 1] !== " " &&
                text[i + 1] !== "_"
            ) {
                const closeIdx = findClosingEmphasis(text, i + 1, "_");
                if (
                    closeIdx !== -1 &&
                    (closeIdx + 1 >= text.length || !/[A-Za-z0-9]/.test(text[closeIdx + 1]))
                ) {
                    flushPlain();
                    const em = doc.createElement("em");
                    appendInlineNodes(doc, em, text.slice(i + 1, closeIdx));
                    parent.appendChild(em);
                    i = closeIdx + 1;
                    continue;
                }
            }

            plain += text[i];
            i++;
        }

        flushPlain();
    }

    function findClosingEmphasis(text, startIndex, marker) {
        for (let i = startIndex; i < text.length; i++) {
            if (text[i] === "\\" && i + 1 < text.length) {
                i++;
                continue;
            }
            if (text[i] === "\n") return -1;
            if (text[i] === marker && text[i - 1] !== " " && text[i + 1] !== marker) {
                return i;
            }
        }
        return -1;
    }

    function appendLinesWithBreaks(doc, parent, lines) {
        lines.forEach((line, index) => {
            if (index > 0) {
                parent.appendChild(doc.createElement("br"));
            }
            appendInlineNodes(doc, parent, line);
        });
    }

    function isTableSeparator(line) {
        return /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line) ||
            /^\s*\|\s*:?-{3,}:?\s*\|\s*$/.test(line);
    }

    function splitTableRow(line) {
        const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
        return trimmed.split("|").map(cell => cell.trim());
    }

    function isBlockBoundary(line) {
        return (
            /^\s*```/.test(line) ||
            /^\s*\$\$/.test(line) ||
            /^\s*\\\[/.test(line) ||
            /^\s{0,3}(?:---+|\*\*\*+|___+)\s*$/.test(line) ||
            /^\s{0,3}#{1,6}\s+/.test(line) ||
            /^\s*>\s?/.test(line) ||
            /^\s*[-*+]\s+/.test(line) ||
            /^\s*\d+\.\s+/.test(line)
        );
    }

    function renderFormattedText(container, rawText) {
        if (!container) return;
        const doc = container.ownerDocument || document;
        const normalized = String(rawText ?? "").replace(/\r\n?/g, "\n");
        const lines = normalized.split("\n");
        const fragment = doc.createDocumentFragment();

        let i = 0;
        while (i < lines.length) {
            const line = lines[i];

            // Skip blank lines
            if (!line.trim()) {
                i++;
                continue;
            }

            // 1. Fenced code block ```...```
            const fenceMatch = line.match(/^\s*```(.*)$/);
            if (fenceMatch) {
                const codeLines = [];
                i++;
                while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
                    codeLines.push(lines[i]);
                    i++;
                }
                if (i < lines.length) i++;
                const pre = doc.createElement("pre");
                pre.className = "et-chat-pre";
                const code = doc.createElement("code");
                code.textContent = codeLines.join("\n");
                pre.appendChild(code);
                fragment.appendChild(pre);
                continue;
            }

            // 2. Display math block $$...$$ or \[...\]
            const singleDollarBlock = line.match(/^\s*\$\$(.+?)\$\$\s*$/);
            if (singleDollarBlock) {
                fragment.appendChild(createMathNode(doc, singleDollarBlock[1], true));
                i++;
                continue;
            }
            const singleBracketBlock = line.match(/^\s*\\\[(.+?)\\\]\s*$/);
            if (singleBracketBlock) {
                fragment.appendChild(createMathNode(doc, singleBracketBlock[1], true));
                i++;
                continue;
            }
            if (/^\s*\$\$\s*$/.test(line) || /^\s*\\\[\s*$/.test(line)) {
                const closeToken = /^\s*\$\$/.test(line) ? "$$" : "\\]";
                const mathLines = [];
                i++;
                while (i < lines.length && lines[i].trim() !== closeToken) {
                    mathLines.push(lines[i]);
                    i++;
                }
                if (i < lines.length) i++;
                fragment.appendChild(createMathNode(doc, mathLines.join(" "), true));
                continue;
            }

            // 3. Horizontal rule --- / *** / ___
            if (/^\s{0,3}(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
                const hr = doc.createElement("hr");
                hr.className = "et-chat-hr";
                fragment.appendChild(hr);
                i++;
                continue;
            }

            // 4. Headings # .. ######
            const headingMatch = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
            if (headingMatch) {
                const level = Math.min(6, headingMatch[1].length);
                const heading = doc.createElement("p");
                heading.className = `et-chat-heading et-chat-heading-${level}`;
                appendInlineNodes(doc, heading, headingMatch[2]);
                fragment.appendChild(heading);
                i++;
                continue;
            }

            // 5. Blockquote > ...
            if (/^\s*>\s?/.test(line)) {
                const quoteLines = [];
                while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
                    quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
                    i++;
                }
                const quote = doc.createElement("blockquote");
                quote.className = "et-chat-quote";
                appendLinesWithBreaks(doc, quote, quoteLines);
                fragment.appendChild(quote);
                continue;
            }

            // 6. Markdown table
            if (
                line.includes("|") &&
                i + 1 < lines.length &&
                isTableSeparator(lines[i + 1])
            ) {
                const headers = splitTableRow(line);
                i += 2;
                const rows = [];
                while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
                    rows.push(splitTableRow(lines[i]));
                    i++;
                }
                const wrap = doc.createElement("div");
                wrap.className = "et-chat-table-wrap";
                const table = doc.createElement("table");
                table.className = "et-chat-table";

                const thead = doc.createElement("thead");
                const headRow = doc.createElement("tr");
                headers.forEach(cell => {
                    const th = doc.createElement("th");
                    appendInlineNodes(doc, th, cell);
                    headRow.appendChild(th);
                });
                thead.appendChild(headRow);
                table.appendChild(thead);

                if (rows.length > 0) {
                    const tbody = doc.createElement("tbody");
                    rows.forEach(rowCells => {
                        const tr = doc.createElement("tr");
                        headers.forEach((_, idx) => {
                            const td = doc.createElement("td");
                            appendInlineNodes(doc, td, rowCells[idx] || "");
                            tr.appendChild(td);
                        });
                        tbody.appendChild(tr);
                    });
                    table.appendChild(tbody);
                }

                wrap.appendChild(table);
                fragment.appendChild(wrap);
                continue;
            }

            // 7. Lists (- / * / + or 1.)
            const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);
            const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
            if (ulMatch || olMatch) {
                const isOrdered = Boolean(olMatch);
                const listEl = doc.createElement(isOrdered ? "ol" : "ul");
                listEl.className = "et-chat-list";

                while (i < lines.length) {
                    const current = lines[i];
                    const itemMatch = isOrdered
                        ? current.match(/^\s*\d+\.\s+(.*)$/)
                        : current.match(/^\s*[-*+]\s+(.*)$/);
                    if (!itemMatch) break;

                    const itemLines = [itemMatch[1]];
                    i++;
                    while (
                        i < lines.length &&
                        lines[i].trim() &&
                        !isBlockBoundary(lines[i]) &&
                        !/^\s*[-*+]\s+/.test(lines[i]) &&
                        !/^\s*\d+\.\s+/.test(lines[i])
                    ) {
                        itemLines.push(lines[i].trim());
                        i++;
                    }

                    const li = doc.createElement("li");
                    appendLinesWithBreaks(doc, li, itemLines);
                    listEl.appendChild(li);
                }

                fragment.appendChild(listEl);
                continue;
            }

            // 8. Paragraph
            const paraLines = [];
            while (i < lines.length && lines[i].trim() && !isBlockBoundary(lines[i])) {
                if (
                    lines[i].includes("|") &&
                    i + 1 < lines.length &&
                    isTableSeparator(lines[i + 1])
                ) {
                    break;
                }
                paraLines.push(lines[i]);
                i++;
            }
            const p = doc.createElement("p");
            p.className = "et-chat-p";
            appendLinesWithBreaks(doc, p, paraLines);
            fragment.appendChild(p);
        }

        container.replaceChildren(fragment);
    }

    const api = {
        renderFormattedText,
        simplifyLatexString
    };

    if (globalScope) {
        globalScope.EduTrackChatFormatter = api;
    }

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
