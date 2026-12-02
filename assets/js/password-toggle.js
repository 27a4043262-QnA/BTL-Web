"use strict";

/* =====================================================
   EDUTRACK - NÚT MẮT HIỆN / ẨN MẬT KHẨU DÙNG CHUNG
   ===================================================== */

(function () {
    function createEyeSvg(visible) {
        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", "18");
        svg.setAttribute("height", "18");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.9");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");

        const addPath = (d) => {
            const path = document.createElementNS(svgNS, "path");
            path.setAttribute("d", d);
            svg.appendChild(path);
        };

        if (visible) {
            // Mắt gạch chéo (đang hiện mật khẩu -> bấm để ẩn)
            addPath("M17.94 17.94A10.94 10.94 0 0 1 12 20C5 20 1 12 1 12a21.77 21.77 0 0 1 5.06-6.94");
            addPath("M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.82 21.82 0 0 1-2.16 3.19");
            addPath("M14.12 14.12a3 3 0 1 1-4.24-4.24");
            const line = document.createElementNS(svgNS, "line");
            line.setAttribute("x1", "1");
            line.setAttribute("y1", "1");
            line.setAttribute("x2", "23");
            line.setAttribute("y2", "23");
            svg.appendChild(line);
        } else {
            // Mắt mở (đang ẩn mật khẩu -> bấm để hiện)
            addPath("M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z");
            const circle = document.createElementNS(svgNS, "circle");
            circle.setAttribute("cx", "12");
            circle.setAttribute("cy", "12");
            circle.setAttribute("r", "3");
            svg.appendChild(circle);
        }

        return svg;
    }

    function syncToggleState(button, input) {
        const isShown = input.type === "text";
        const baseLabel = button.dataset.labelBase || "mật khẩu";
        const label = isShown ? `Ẩn ${baseLabel}` : `Hiển thị ${baseLabel}`;

        button.setAttribute("aria-pressed", String(isShown));
        button.setAttribute("aria-label", label);
        button.setAttribute("title", label);
        button.replaceChildren(createEyeSvg(isShown));
    }

    function initPasswordToggles() {
        document.querySelectorAll(".et-password-toggle[data-password-target]").forEach(button => {
            if (button.dataset.etPasswordBound === "true") return;

            const input = document.getElementById(button.dataset.passwordTarget);
            if (!input) return;

            button.dataset.etPasswordBound = "true";
            syncToggleState(button, input);

            button.addEventListener("click", () => {
                input.type = input.type === "password" ? "text" : "password";
                syncToggleState(button, input);
                input.focus({ preventScroll: true });
            });

            const form = input.form;
            if (form && form.dataset.etPasswordResetBound !== "true") {
                form.dataset.etPasswordResetBound = "true";
                form.addEventListener("reset", () => {
                    window.requestAnimationFrame(() => {
                        form.querySelectorAll(".et-password-toggle[data-password-target]").forEach(btn => {
                            const target = document.getElementById(btn.dataset.passwordTarget);
                            if (target) {
                                target.type = "password";
                                syncToggleState(btn, target);
                            }
                        });
                    });
                });
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initPasswordToggles, { once: true });
    } else {
        initPasswordToggles();
    }

    document.addEventListener("edutrack:page-loaded", initPasswordToggles);
})();