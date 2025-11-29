let isRunning = false;
let hasAnswered = false;
let overlayCreated = false;
let shadowRoot = null;
let panelElement = null;
let isVisible = true;
let isInjected = false;
let isConnected = false;
let clickBlocker = null;
let timerInterval = null;

// Site Configuration
const SITE_CONFIG = {
    naurok: {
        check: () => window.location.hostname.includes('naurok.com.ua'),
        selectors: {
            headerLogo: '.test-header .text-center img[src*="logo.png"]',
            questionText: '.test-content-text-inner',
            questionImage: '.test-content-image img',
            options: '.question-option-inner',
            correctOption: '.question-option-inner.correct',
            saveButton: '.test-multiquiz-save-button',
            results: '/test/complete/',
            darkModeTargets: `
                html, body, .test-content, .test-header, .test-footer, .test-multiquiz-save-button, .test-card,
                div[class*="test"], div[class*="content"], section, article, main,
                .question-option, .question-option-inner
            `
        },
        clickOption: (el) => el.click(),
        getOptionText: (el) => el.innerText.trim(),
        getQuestionText: () => document.querySelector('.test-content-text-inner')?.innerText.trim()
    },
    vseosvita: {
        check: () => window.location.hostname.includes('vseosvita.ua'),
        selectors: {
            headerLogo: '.n-go-header-left', // Target header area to inject
            questionText: '.n-go-body-test p', // Need to be careful here, might need more specific selector
            questionImage: '.n-go-body-test img',
            options: '.n-go-body-test label', // Labels usually contain the text
            correctOption: '.n-go-body-test label.correct', // Hypothetical, need to check if they mark it
            saveButton: 'button.n-go-body-btn-col.v-blue-button-test',
            results: '/test/go-olp-result', // Hypothetical
            darkModeTargets: `
                html, body, .full-screen-container, .n-go-header, .n-go-body, .n-go-footer,
                .n-go-body-test, .n-go-body-test label, .n-go-body-test input
            `
        },
        clickOption: (el) => el.click(),
        getOptionText: (el) => el.innerText.trim(),
        getQuestionText: () => {
            // Vseosvita structure might be different, let's try to find the question text
            // It often appears before the answers.
            const container = document.querySelector('.n-go-body-test');
            if (!container) return null;
            // distinct from labels
            const paragraphs = Array.from(container.querySelectorAll('p, div.text-content'));
            // Filter out paragraphs that are inside labels (answers)
            const questionParas = paragraphs.filter(p => !p.closest('label'));
            return questionParas.map(p => p.innerText).join('\n').trim();
        }
    }
};

function getCurrentSite() {
    if (SITE_CONFIG.naurok.check()) return SITE_CONFIG.naurok;
    // Vseosvita disabled - coming soon
    // if (SITE_CONFIG.vseosvita.check()) return SITE_CONFIG.vseosvita;
    return null;
}

const currentSite = getCurrentSite();

// Shadow DOM implementation to isolate styles
function replaceHeaderLogo() {
    if (!currentSite) return;

    const headerLogoImg = document.querySelector(currentSite.selectors.headerLogo);
    // For Vseosvita, we might want to inject into the header differently if there's no logo image to replace
    // But let's try to find a good spot.

    let parentDiv;
    if (headerLogoImg) {
        parentDiv = headerLogoImg.parentElement;
        headerLogoImg.style.display = 'none';
    } else if (currentSite === SITE_CONFIG.vseosvita) {
        // Fallback for Vseosvita if selector fails or isn't an image
        const header = document.querySelector('.n-go-header');
        if (header) {
            parentDiv = header;
            // Maybe hide existing content in header center?
        } else {
            return;
        }
    } else {
        return;
    }

    // Create host element
    const container = document.createElement('div');
    container.className = 'neurotest-header-container';
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.justifyContent = 'center';
    container.style.position = 'relative';
    container.style.height = '40px';
    container.style.zIndex = '2147483647'; // Max z-index
    if (currentSite === SITE_CONFIG.vseosvita) {
        container.style.width = '100%'; // Ensure it takes space in flex header
        container.style.position = 'absolute';
        container.style.left = '0';
        container.style.top = '0';
    }

    // Attach Shadow DOM
    shadowRoot = container.attachShadow({ mode: 'open' });

    // Define Styles
    const style = document.createElement('style');
    style.textContent = `
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');

        :host {
            font-family: 'Roboto', sans-serif;
            line-height: normal;
            display: block;
            overflow: visible;
        }

        * {
            box-sizing: border-box;
            font-family: 'Roboto', sans-serif;
        }

        .neurotest-wrapper {
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            height: 40px;
            overflow: visible;
        }

        /* Material 3 Spinner */
        .neurotest-spinner {
            width: 24px;
            height: 24px;
            animation: neurotest-rotate 1.5s linear infinite;
            opacity: 0;
            transition: opacity 0.3s ease;
            position: absolute;
            display: block;
        }

        .neurotest-spinner.visible {
            opacity: 1;
        }

        .neurotest-spinner .path {
            stroke: #A8C7FA; /* Google Blue */
            stroke-width: 3;
            stroke-linecap: round;
            animation: neurotest-dash 1.5s ease-in-out infinite;
        }

        @keyframes neurotest-rotate { 100% { transform: rotate(360deg); } }
        @keyframes neurotest-dash {
            0% { stroke-dasharray: 1, 150; stroke-dashoffset: 0; }
            50% { stroke-dasharray: 90, 150; stroke-dashoffset: -35; }
            100% { stroke-dasharray: 90, 150; stroke-dashoffset: -124; }
        }

        .neurotest-logo {
            font-size: 20px;
            font-weight: 500;
            color: #E2E2E6;
            opacity: 0;
            transform: translateY(5px);
            transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
            cursor: pointer;
            position: relative;
            z-index: 10;
            display: flex;
            align-items: center;
            gap: 8px;
            background: #1F2127; /* Surface Container */
            padding: 6px 16px;
            border-radius: 9999px;
            border: none; /* No border for cleaner look */
        }

        .neurotest-logo.visible {
            opacity: 1;
            transform: translateY(0);
        }
        
        .neurotest-logo span {
            color: #E2E2E6;
            font-weight: 500;
        }

        /* Material 3 Menu */
        .neurotest-info-dropdown {
            position: absolute;
            top: calc(100% + 8px);
            left: 50%;
            transform: translateX(-50%) scale(0.9);
            background: #1F2127; /* Surface Container */
            border: none;
            border-radius: 16px;
            padding: 8px 0;
            width: 240px;
            box-shadow: 0 4px 8px 3px rgba(0, 0, 0, 0.15);
            opacity: 0;
            pointer-events: none;
            transition: all 0.2s cubic-bezier(0.2, 0, 0, 1);
            z-index: 100;
            text-align: left;
            overflow: hidden;
        }

        .neurotest-logo:hover .neurotest-info-dropdown {
            opacity: 1;
            transform: translateX(-50%) scale(1);
            pointer-events: auto;
        }

        .neurotest-info-item {
            padding: 12px 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            transition: background 0.1s;
        }
        
        .neurotest-info-item:hover {
            background: rgba(255, 255, 255, 0.05);
        }

        .neurotest-info-label {
            font-size: 14px;
            color: #C4C7C5;
            font-weight: 500;
        }
        
        .neurotest-info-value {
            font-size: 14px;
            color: #E2E2E6;
            font-weight: 500;
            display: flex;
            align-items: center;
        }
        
        .neurotest-status-svg {
            width: 16px;
            height: 16px;
            animation: neurotest-rotate 2s linear infinite;
            margin-right: 8px;
        }
        
        .neurotest-status-svg .path {
            stroke: #A8C7FA;
            stroke-linecap: round;
            animation: neurotest-dash 1.5s ease-in-out infinite;
        }
    `;

    // Define HTML
    const wrapper = document.createElement('div');
    wrapper.className = 'neurotest-wrapper';
    wrapper.innerHTML = `
        <div class="neurotest-spinner visible" id="neurotest-main-spinner">
            <svg viewBox="0 0 50 50" width="24" height="24">
                <circle class="path" cx="25" cy="25" r="20" fill="none" stroke-width="4"></circle>
            </svg>
        </div>

        <div class="neurotest-logo" id="neurotest-main-logo">
            <span>Neurotest</span>
            <div class="neurotest-info-dropdown">
                <div class="neurotest-info-item">
                    <span class="neurotest-info-label">Статус</span>
                    <span class="neurotest-info-value" id="neurotest-status">
                        <svg class="neurotest-status-svg" viewBox="0 0 50 50">
                            <circle class="path" cx="25" cy="25" r="20" fill="none" stroke-width="5"></circle>
                        </svg>
                        Підключення...
                    </span>
                </div>
                <div class="neurotest-info-item">
                    <span class="neurotest-info-label">Час</span>
                    <span class="neurotest-info-value" id="neurotest-timer">00:00</span>
                </div>
                <div class="neurotest-info-item">
                    <span class="neurotest-info-label">Питання</span>
                    <span class="neurotest-info-value" id="neurotest-questions">-- / --</span>
                </div>
                <div class="neurotest-info-item">
                    <span class="neurotest-info-label">Модель</span>
                    <span class="neurotest-info-value">Neurotest Basic</span>
                </div>
            </div>
        </div>
    `;

    shadowRoot.appendChild(style);
    shadowRoot.appendChild(wrapper);
    parentDiv.appendChild(container);
}

function createPanel() {
    if (overlayCreated) return;
    overlayCreated = true;

    replaceHeaderLogo();
    startConnectionSequence();
}

function startConnectionSequence() {
    updateStatus("Підключення...");

    setTimeout(() => {
        updateStatus("Перевірка моделі...");
        testModelConnection();
    }, 2000);
}

function testModelConnection() {
    chrome.runtime.sendMessage({ action: "testConnection" }, (response) => {
        if (response && response.success) {
            onConnectionSuccess();
        } else {
            onConnectionFailed();
        }
    });
}

function injectDarkMode() {
    if (document.getElementById('neurotest-dark-mode')) return;
    if (!currentSite) return;

    const style = document.createElement('style');
    style.id = 'neurotest-dark-mode';
    style.textContent = `
        /* Material You Dark Mode Injection */
        ${currentSite.selectors.darkModeTargets} {
            background-color: #111318 !important; /* Surface */
            background: #111318 !important;
            color: #E2E2E6 !important; /* On Surface */
            border-color: #44474E !important; /* Outline Variant */
        }

        /* Buttons / Interactive Elements overrides (Flat Material 3) */
        .question-option, .n-go-body-test label {
            background-color: #1F2127 !important; /* Surface Container */
            border: none !important; /* Remove border for cleaner look */
            border-radius: 16px !important; /* Larger radius */
            color: #E2E2E6 !important;
            transition: background-color 0.2s !important;
            padding: 16px !important;
        }

        .question-option:hover, .n-go-body-test label:hover {
            background-color: #292B32 !important; /* Surface Container High */
        }

        /* Selected Option (Simulated) */
        .question-option.selected {
            background-color: #0842A0 !important; /* Primary Container */
            color: #D6E3FF !important; /* On Primary Container */
        }

        /* Text Overrides */
        h1, h2, h3, h4, h5, h6 {
            color: #E2E2E6 !important;
            font-family: 'Roboto', sans-serif !important;
        }

        p, span, div, a, li, ul, ol, label {
            color: #C4C7C5 !important; /* On Surface Variant */
            font-family: 'Roboto', sans-serif !important;
        }
        
        /* Hide original logo */
        img[src*="logo"] {
            opacity: 0 !important;
            pointer-events: none !important;
        }
        
        /* Checkbox/Radio Accent */
        input[type="radio"], input[type="checkbox"] {
             accent-color: #A8C7FA !important;
        }
        
        /* Custom Scrollbar for the page */
        ::-webkit-scrollbar {
            width: 8px;
            background: #111318;
        }
        ::-webkit-scrollbar-thumb {
            background: #44474E;
            border-radius: 4px;
        }
    `;
    document.head.appendChild(style);
}

function removeDarkMode() {
    const style = document.getElementById('neurotest-dark-mode');
    if (style) style.remove();
}

function onConnectionSuccess() {
    isConnected = true;
    updateStatus("Активно");

    if (!shadowRoot) return;
    const spinner = shadowRoot.getElementById('neurotest-main-spinner');
    const logo = shadowRoot.getElementById('neurotest-main-logo');

    if (spinner) spinner.classList.remove('visible');

    setTimeout(() => {
        if (logo) logo.classList.add('visible');
    }, 300);

    injectDarkMode(); // Inject Dark Mode
    blockUserClicks();

    setTimeout(() => {
        startTime = Date.now();
        startTimer();
        runSolver();
    }, 1500);
}

function onConnectionFailed() {
    updateStatus("Помилка з'єднання");
    setTimeout(() => {
        updateStatus("Повторна спроба...");
        testModelConnection();
    }, 3000);
}

let startTime = Date.now();
function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        if (!shadowRoot) return;
        const timerEl = shadowRoot.getElementById('neurotest-timer');

        if (isConnected) {
            const diff = Math.floor((Date.now() - startTime) / 1000);
            const m = Math.floor(diff / 60).toString().padStart(2, '0');
            const s = (diff % 60).toString().padStart(2, '0');
            const timeString = `${m}:${s}`;

            if (timerEl) timerEl.textContent = timeString;
        }
    }, 1000);
}

function updateStatus(text) {
    if (!shadowRoot) return;
    const el = shadowRoot.getElementById('neurotest-status');
    if (el) {
        el.innerHTML = `
            <svg class="neurotest-status-svg" viewBox="0 0 50 50">
                <circle class="path" cx="25" cy="25" r="20" fill="none" stroke-width="4"></circle>
            </svg>
            ${text}
        `;
    }
}

function checkResults() {
    if (!currentSite) return false;
    return window.location.href.includes(currentSite.selectors.results);
}

function blockUserClicks() {
    if (clickBlocker) return;

    clickBlocker = (e) => {
        if (!e.isTrusted) return;
        // Check if click is on an option
        // We need a generic way to check if it's an option, or just block everything except our UI
        // For now, let's block specific containers
        if (e.target.closest(currentSite?.selectors.options || '.question-option')) {
            e.stopPropagation();
            e.preventDefault();
            return false;
        }
    };

    document.addEventListener('click', clickBlocker, true);
    document.addEventListener('mousedown', clickBlocker, true);
}

function unblockUserClicks() {
    if (clickBlocker) {
        document.removeEventListener('click', clickBlocker, true);
        document.removeEventListener('mousedown', clickBlocker, true);
        clickBlocker = null;
    }
}

function disableInjection() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    unblockUserClicks();
    removeDarkMode(); // Remove Dark Mode

    const container = document.querySelector('.neurotest-header-container');
    if (container) container.remove();

    if (currentSite) {
        const headerLogoImg = document.querySelector(currentSite.selectors.headerLogo);
        if (headerLogoImg) headerLogoImg.style.display = '';
    }

    isInjected = false;
    isConnected = false;
    isRunning = false;
    hasAnswered = false;
    overlayCreated = false;
    shadowRoot = null;
    startTime = Date.now();
}

function runSolver() {
    if (!isInjected || !isConnected || checkResults() || isRunning) return;
    if (!currentSite) return;

    isRunning = true;
    updateStatus("Сканування...");

    setTimeout(() => {
        if (checkResults()) { isRunning = false; return; }

        const questionText = currentSite.getQuestionText();
        const optionsEl = document.querySelectorAll(currentSite.selectors.options);

        if (questionText && optionsEl.length > 0) {
            // Check for already correct answer (if visible)
            const correctOption = document.querySelector(currentSite.selectors.correctOption);
            if (correctOption) {
                updateStatus("Знайдено в DOM!");
                setTimeout(() => {
                    currentSite.clickOption(correctOption);
                    hasAnswered = true;
                    setTimeout(() => {
                        isRunning = false;
                        hasAnswered = false;
                        runSolver();
                    }, 3000);
                }, 500);
                return;
            }

            let textData = "Question: " + questionText + "\nOptions:\n";

            let questionImageUrl = null;
            const questionImageEl = document.querySelector(currentSite.selectors.questionImage);
            if (questionImageEl && questionImageEl.src) {
                questionImageUrl = questionImageEl.src;
                updateStatus("Знайдено картинку!");
            }

            optionsEl.forEach((opt, index) => {
                let optText = currentSite.getOptionText(opt);

                const images = opt.querySelectorAll('img');
                const bgImage = window.getComputedStyle(opt).backgroundImage;

                if (images.length > 0) {
                    images.forEach(img => optText += ` [IMAGE: ${img.src}]`);
                }

                if (bgImage && bgImage !== 'none') {
                    const url = bgImage.slice(4, -1).replace(/["']/g, "");
                    optText += ` [IMAGE: ${url}]`;
                }

                textData += (index + 1) + ". " + optText + "\n";
            });

            updateStatus("Вирішення...");
            chrome.runtime.sendMessage({
                action: "analyzeContent",
                data: {
                    text: textData,
                    imageUrl: questionImageUrl
                }
            });
        } else {
            updateStatus("Очікування...");
            isRunning = false;
        }
    }, 1500);
}

// Fullscreen Blocker (disabled - vseosvita not ready)
// function injectFullscreenBlocker() {
//     if (!SITE_CONFIG.vseosvita.check()) return;
//     const script = document.createElement('script');
//     script.textContent = `
//         (function() {
//             const noop = () => { console.log('Neurotest: Fullscreen blocked'); };
//             Element.prototype.requestFullscreen = noop;
//             Element.prototype.webkitRequestFullscreen = noop;
//             Element.prototype.mozRequestFullScreen = noop;
//             Element.prototype.msRequestFullscreen = noop;
//             document.exitFullscreen = noop;
//             document.webkitExitFullscreen = noop;
//             document.mozCancelFullScreen = noop;
//             document.msExitFullscreen = noop;
//         })();
//     `;
//     (document.head || document.documentElement).appendChild(script);
//     script.remove();
// }
// injectFullscreenBlocker();

// Persistence Logic
chrome.storage.local.get(['neurotest_active_domain'], (result) => {
    if (result.neurotest_active_domain && window.location.hostname.includes(result.neurotest_active_domain)) {
        // Auto-inject
        isInjected = true;
        createPanel();
    }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "checkStatus") {
        sendResponse({ injected: isInjected, running: isRunning });
        return true;
    }

    if (request.action === "toggleInjection") {
        isInjected = true;
        if (!overlayCreated) createPanel();

        // Save state
        const domain = currentSite === SITE_CONFIG.vseosvita ? 'vseosvita.ua' : 'naurok.com.ua';
        chrome.storage.local.set({ neurotest_active_domain: domain });

        sendResponse({ success: true });
        return true;
    }

    if (request.action === "disableInjection") {
        disableInjection();
        chrome.storage.local.remove('neurotest_active_domain');
        sendResponse({ success: true });
        return true;
    }

    if (request.action === "resultReceived") {
        if (request.error || !request.result) {
            updateStatus("Помилка API");
            isRunning = false;
            setTimeout(runSolver, 2000);
            return;
        }

        const answers = request.result.split(',').map(s => parseInt(s.trim()));
        const options = document.querySelectorAll(currentSite.selectors.options);
        let found = false;

        answers.forEach(num => {
            if (options[num - 1]) {
                currentSite.clickOption(options[num - 1]);
                found = true;
            }
        });

        if (found) {
            updateStatus("Відповідь обрано!");

            const saveButton = document.querySelector(currentSite.selectors.saveButton);
            if (saveButton && saveButton.offsetParent !== null) {
                setTimeout(() => {
                    saveButton.click();
                    updateStatus("Збережено!");
                }, 500);
            }

            hasAnswered = true;
            setTimeout(() => {
                isRunning = false;
                hasAnswered = false;
                runSolver();
            }, 3000);
        } else {
            updateStatus("Не знайдено");
            isRunning = false;
        }
    }
});

let lastUpdate = 0;
function updateQuestionProgress() {
    const now = Date.now();
    if (now - lastUpdate < 1000) return;
    lastUpdate = now;

    if (!shadowRoot) return;
    const counterEl = shadowRoot.getElementById('neurotest-questions');
    if (!counterEl) return;

    const bodyText = document.body.innerText;
    const match = bodyText.match(/Питання\s+(\d+)\s+(?:з|\/)\s+(\d+)/i) || bodyText.match(/(\d+)\s+\/\s+(\d+)/);

    if (match) {
        counterEl.textContent = `${match[1]} / ${match[2]}`;
    }
}

const observer = new MutationObserver(() => {
    if (isInjected && checkResults()) {
        disableInjection();
        chrome.storage.local.remove('neurotest_active_domain');
        return;
    }

    if (isInjected) updateQuestionProgress();

    if (!isInjected || !isConnected || checkResults() || isRunning || hasAnswered) return;

    // Check if we have a question visible
    if (currentSite && document.querySelector(currentSite.selectors.questionText)) {
        runSolver();
    }
});

observer.observe(document.body, { childList: true, subtree: true });

window.addEventListener('beforeunload', () => {
    // Do not disable on unload if we want persistence, but we might want to clean up UI
    // actually, if we persist, we don't want to disableInjection() which clears state?
    // No, disableInjection() just removes UI.
    // But I added chrome.storage.local.remove in the message handler for disableInjection.
    // So here we should just remove UI but NOT clear storage if it's a reload.
    // However, disableInjection() sets isInjected = false.
    // If we reload, the script runs again, checks storage, and sets isInjected = true.
    // So it's fine.
    if (isInjected) {
        // Just cleanup UI, don't change storage
        const container = document.querySelector('.neurotest-header-container');
        if (container) container.remove();
        const headerLogoImg = document.querySelector(currentSite?.selectors.headerLogo);
        if (headerLogoImg) headerLogoImg.style.display = '';
        removeDarkMode();
    }
});
