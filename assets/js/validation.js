
"use strict";

// Kiểm tra một giá trị bắt buộc
function isRequired(value) {
    return String(value ?? "").trim().length > 0;
}

// Kiểm tra giá trị có phải số hợp lệ
function isValidNumber(value, min, max) {
    if (!isRequired(value)) return false;

    const normalized = String(value).trim().replace(",", ".");
    if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return false;

    const number = Number(normalized);

    return Number.isFinite(number)
        && number >= min
        && number <= max;
}

// Kiểm tra số tín chỉ: số nguyên dương
function isValidCredits(value) {
    return isValidNumber(value, 1, 10)
        && Number.isInteger(Number(value));
}

// Kiểm tra điểm hệ 10
function isValidScore(value) {
    return isValidNumber(value, 0, 10);
}

// Kiểm tra GPA hệ 4
function isValidGPA(value) {
    return isValidNumber(value, 0, 4);
}

// Kiểm tra email
function isValidEmail(value) {
    if (!isRequired(value)) return false;

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        String(value).trim()
    );
}

// Kiểm tra số điện thoại Việt Nam
function isValidPhone(value) {
    const phone = String(value ?? "")
        .replace(/[\s.-]/g, "");

    return /^(0|\+84)[35789]\d{8}$/.test(phone);
}

// Hiển thị thông báo lỗi bên cạnh trường nhập
function showFieldError(input, message) {
    clearFieldError(input);

    input.classList.add("is-invalid");
    input.setAttribute("aria-invalid", "true");

    const error = document.createElement("small");
    error.className = "gpa-field-error";
    error.textContent = message;

    input.insertAdjacentElement("afterend", error);
}

// Xóa thông báo lỗi của một trường
function clearFieldError(input) {
    input.classList.remove("is-invalid");
    input.removeAttribute("aria-invalid");

    const error = input.nextElementSibling;

    if (error && error.classList.contains("gpa-field-error")) {
        error.remove();
    }
}
function isValidLength(value, min, max) {
    const text = String(value ?? "").trim();

    return text.length >= min && text.length <= max;
}

// Chặn nhập ngoài khoảng min..max ngay khi gõ/dán (hỗ trợ cả dấu . và ,)
function bindNumericRangeGuard(
    root,
    selector = '[data-min][data-max]:not([readonly]), input[type="number"][min][max]:not([readonly])'
) {
    if (!root || root.dataset.etNumericGuardBound === "true") return;
    root.dataset.etNumericGuardBound = "true";

    const lastValidValues = new WeakMap();
    const validPattern = /^\d+(?:\.\d{0,2})?$/;

    function normalizeDecimalText(value) {
        return String(value ?? "").replace(/,/g, ".");
    }

    function getBounds(input) {
        const minRaw = input.dataset.min ?? input.min;
        const maxRaw = input.dataset.max ?? input.max;
        if (minRaw === "" || maxRaw === "") return null;
        const min = Number(minRaw);
        const max = Number(maxRaw);
        if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
            return null;
        }
        return { min, max };
    }

    function isAcceptableValue(raw, bounds) {
        if (raw === "") return true;
        if (!validPattern.test(raw)) return false;
        const num = Number(raw);
        return Number.isFinite(num) && num >= bounds.min && num <= bounds.max;
    }

    function restoreCursor(input, pos) {
        if (input.type === "text" && typeof pos === "number") {
            try {
                input.setSelectionRange(pos, pos);
            } catch (_) {
                // Bỏ qua nếu input không hỗ trợ selectionRange
            }
        }
    }

    function getTargetInput(event) {
        if (!(event.target instanceof HTMLInputElement)) return null;
        if (!event.target.matches(selector)) return null;
        const bounds = getBounds(event.target);
        return bounds ? { input: event.target, bounds } : null;
    }

    root.addEventListener("focusin", event => {
        const match = getTargetInput(event);
        if (!match) return;
        const { input, bounds } = match;
        const normalized = normalizeDecimalText(input.value);
        const initial = !input.validity?.badInput && isAcceptableValue(normalized, bounds)
            ? normalized
            : "";
        lastValidValues.set(input, initial);
    });

    root.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const match = getTargetInput(event);
        if (!match) return;
        if (event.key.length === 1 && !/^[\d.,]$/.test(event.key)) {
            event.preventDefault();
        }
    });

    root.addEventListener("beforeinput", event => {
        const match = getTargetInput(event);
        if (!match) return;
        if (event.data && /[^\d.,]/.test(event.data)) {
            event.preventDefault();
        }
    });

    root.addEventListener("paste", event => {
        const match = getTargetInput(event);
        if (!match) return;
        const text = normalizeDecimalText((event.clipboardData?.getData("text") || "").trim());
        if (!text) return;
        const num = Number(text);
        if (
            !/^\d+(?:\.\d{1,2})?$/.test(text) ||
            !Number.isFinite(num) ||
            num < match.bounds.min ||
            num > match.bounds.max
        ) {
            event.preventDefault();
        }
    });

    root.addEventListener("input", event => {
        const match = getTargetInput(event);
        if (!match) return;
        const { input, bounds } = match;

        if (!lastValidValues.has(input)) {
            lastValidValues.set(input, "");
        }

        if (input.validity?.badInput) {
            input.value = lastValidValues.get(input) ?? "";
            return;
        }

        const caret = input.type === "text" ? input.selectionStart : null;
        const raw = input.value;
        const normalized = normalizeDecimalText(raw);

        if (isAcceptableValue(normalized, bounds)) {
            if (normalized !== raw) {
                input.value = normalized;
                restoreCursor(input, caret);
            }
            lastValidValues.set(input, normalized);
        } else {
            const fallback = lastValidValues.get(input) ?? "";
            input.value = fallback;
            if (caret !== null) {
                restoreCursor(input, Math.max(0, Math.min(caret - 1, fallback.length)));
            }
        }
    });

    root.addEventListener("focusout", event => {
        const match = getTargetInput(event);
        if (!match) return;
        const { input, bounds } = match;
        const normalized = normalizeDecimalText(input.value);
        if (input.validity?.badInput || !isAcceptableValue(normalized, bounds)) {
            input.value = lastValidValues.get(input) ?? "";
            return;
        }
        const cleaned = normalized.endsWith(".") ? normalized.slice(0, -1) : normalized;
        if (cleaned !== input.value) {
            input.value = cleaned;
        }
        lastValidValues.set(input, cleaned);
    });
}

/**
 * Chuẩn hóa chuỗi tên/mã môn học để so khớp không phân biệt dấu và chữ hoa/thường.
 * @param {string} text
 * @returns {string}
 */
function normalizeCourseText(text) {
    return String(text || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/\s+/g, " ");
}

/**
 * Tạo bảng tra cứu môn học theo nhãn đầy đủ, tên môn và mã học phần.
 * @param {Array<{name: string, code: string, credits: number}>} courses
 * @param {(course: {name: string, code: string, credits: number}) => string} [formatLabel]
 * @returns {Map<string, {name: string, code: string, credits: number}>}
 */
function buildCourseLookup(courses, formatLabel) {
    const lookup = new Map();
    if (!Array.isArray(courses)) return lookup;

    const labelFn = typeof formatLabel === "function"
        ? formatLabel
        : course => `${course.name} (${course.code})`;

    courses.forEach(course => {
        if (!course || !course.name || !course.code) return;
        const fullKey = normalizeCourseText(labelFn(course));
        const nameKey = normalizeCourseText(course.name);
        const codeKey = normalizeCourseText(course.code);

        if (fullKey) lookup.set(fullKey, course);
        if (nameKey && !lookup.has(nameKey)) lookup.set(nameKey, course);
        if (codeKey && !lookup.has(codeKey)) lookup.set(codeKey, course);
    });

    return lookup;
}

/**
 * Đồng bộ trạng thái trùng môn học trên tất cả các dòng trong bảng môn học.
 * Dòng trùng sẽ bị xóa courseCode và creditsInput.value để không cộng dồn tín chỉ.
 * @param {HTMLElement} courseBody
 * @param {object} [options]
 * @param {Map<string, {name: string, code: string, credits: number}>} [options.courseLookup]
 * @param {(row: HTMLTableRowElement) => HTMLInputElement|null} [options.getNameInput]
 * @param {(row: HTMLTableRowElement) => HTMLInputElement|null} [options.getCreditsInput]
 * @returns {boolean} true nếu có ít nhất 1 dòng bị trùng môn
 */
function syncDuplicateCourseRows(courseBody, options = {}) {
    if (!courseBody) return false;

    const courseLookup = options.courseLookup instanceof Map
        ? options.courseLookup
        : null;
    const getNameInput = typeof options.getNameInput === "function"
        ? options.getNameInput
        : row => row.querySelector('input[type="text"]');
    const getCreditsInput = typeof options.getCreditsInput === "function"
        ? options.getCreditsInput
        : row => row.querySelectorAll("input")[1] || null;

    const seenByKey = new Map();
    let hasDuplicates = false;

    [...courseBody.querySelectorAll("tr")].forEach((row, index) => {
        const nameInput = getNameInput(row);
        if (!nameInput) return;

        const creditsInput = getCreditsInput(row);
        const rawValue = nameInput.value.trim();

        if (!rawValue) {
            if (nameInput.dataset.etDuplicate === "true") {
                delete nameInput.dataset.etDuplicate;
                clearFieldError(nameInput);
            }
            return;
        }

        const matchedCourse = courseLookup
            ? (courseLookup.get(normalizeCourseText(rawValue))
                || (nameInput.dataset.courseCode
                    ? courseLookup.get(normalizeCourseText(nameInput.dataset.courseCode))
                    : null))
            : null;

        const resolvedCode = matchedCourse?.code || nameInput.dataset.courseCode || "";
        const canonicalKey = resolvedCode
            ? `code:${resolvedCode.trim().toUpperCase()}`
            : `text:${normalizeCourseText(rawValue)}`;

        const firstRowNumber = seenByKey.get(canonicalKey);
        if (firstRowNumber !== undefined) {
            hasDuplicates = true;
            delete nameInput.dataset.courseCode;
            if (creditsInput) {
                creditsInput.value = "";
                clearFieldError(creditsInput);
            }
            nameInput.dataset.etDuplicate = "true";
            showFieldError(
                nameInput,
                `Môn học này đã được chọn ở dòng ${firstRowNumber}.`
            );
            return;
        }

        seenByKey.set(canonicalKey, index + 1);

        const wasDuplicate = nameInput.dataset.etDuplicate === "true";
        if (wasDuplicate) {
            delete nameInput.dataset.etDuplicate;
            clearFieldError(nameInput);
        }

        if (matchedCourse) {
            nameInput.dataset.courseCode = matchedCourse.code;
            if (creditsInput && (wasDuplicate || !creditsInput.value)) {
                creditsInput.value = String(matchedCourse.credits);
                clearFieldError(creditsInput);
            }
        }
    });

    return hasDuplicates;
}

// Gom các hàm thành một đối tượng có thể sử dụng lại
window.EDUValidation = {
    isRequired,
    isValidNumber,
    isValidCredits,
    isValidScore,
    isValidGPA,
    isValidEmail,
    isValidPhone,
    isValidLength,
    showFieldError,
    clearFieldError,
    bindNumericRangeGuard,
    normalizeCourseText,
    buildCourseLookup,
    syncDuplicateCourseRows
};
