// --- Global State ---
let appMode = 'lookup';
let currentDomain = '';
let lastQueryData = null; // New global variable to reliably store DNS results
let selectedESP = 'moosend'; // Default ESP

// --- ESP Configuration ---
const ESP_CONFIG = {
    moosend: {
        name: 'Moosend',
        spfInclude: 'include:spfa.mailendo.com',
        spfIncludes: ['include:spfa.mailendo.com'],
        defaultSelector: 'ms',
        color: '#5a67d8',
        cssClass: 'moosend-spf',
        dkimInstructions: 'Moosend typically uses the DKIM selector "ms".'
    },
    constantcontact: {
        name: 'Constant Contact',
        spfInclude: 'include:ctct.net',
        spfIncludes: ['include:ctct.net', 'include:_ext.constantcontact.com', 'include:constantcontact.com'],
        defaultSelector: 'k1',
        alternativeSelectors: ['s1', 'constantcontact', 'cc-dkim'],
        color: '#f97066',
        cssClass: 'cc-spf',
        dkimInstructions: 'Common selectors: k1, s1, constantcontact. Check your Constant Contact account for the exact selector.'
    }
};

// --- Event Listeners ---
document.getElementById('startLookupBtn').addEventListener('click', () => startApp('lookup'));
document.getElementById('startSetupBtn').addEventListener('click', () => startApp('setup'));
document.getElementById('switchToSetupBtn').addEventListener('click', () => startApp('setup'));
document.getElementById('mainBtn').addEventListener('click', handleMainButtonClick);
document.getElementById('resetBtn').addEventListener('click', () => resetApp(false));
document.getElementById('domain').addEventListener('input', (e) => {
    currentDomain = e.target.value;
    const mainBtn = document.getElementById('mainBtn');
    if (mainBtn && mainBtn.dataset.state === 'dnsChecked') {
        // Clear results section completely
        const resultsSection = document.getElementById('results-section');
        if (resultsSection) {
            resultsSection.innerHTML = '';
            resultsSection.classList.add('hidden');
        }

        // Reset button state
        mainBtn.dataset.state = 'initial';
        const btnText = appMode === 'lookup' ? 'Lookup Domain' : 'Check DNS';
        const btnTextEl = mainBtn.querySelector('#btnText');
        const btnIconEl = mainBtn.querySelector('#btnIcon');
        if (btnTextEl) btnTextEl.textContent = btnText;
        if (btnIconEl) btnIconEl.classList.add('hidden');

        clearPreviousResults();

        // Clear error messages
        const errorBox = document.getElementById('error-box');
        if (errorBox) errorBox.classList.add('hidden');
    }
});
document.getElementById('domain').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleMainButtonClick(); } });
document.getElementById('espSelect').addEventListener('change', (e) => {
    selectedESP = e.target.value;
    // Reset any previous results if ESP changes
    const mainBtn = document.getElementById('mainBtn');
    if (mainBtn && mainBtn.dataset.state === 'dnsChecked') {
        // Clear the results section completely
        const resultsSection = document.getElementById('results-section');
        if (resultsSection) {
            resultsSection.innerHTML = '';
            resultsSection.classList.add('hidden');
        }

        // Reset button state
        mainBtn.dataset.state = 'initial';
        const btnText = appMode === 'lookup' ? 'Lookup Domain' : 'Check DNS';
        const btnTextEl = mainBtn.querySelector('#btnText');
        const btnIconEl = mainBtn.querySelector('#btnIcon');
        if (btnTextEl) btnTextEl.textContent = btnText;
        if (btnIconEl) btnIconEl.classList.add('hidden');

        clearPreviousResults();

        // Clear any error messages
        const errorBox = document.getElementById('error-box');
        if (errorBox) errorBox.classList.add('hidden');
    }
});

// --- Core Functions ---
function startApp(mode) {
    appMode = mode;
    document.getElementById('welcome-screen').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');
    document.getElementById('domain').value = currentDomain;

    if (appMode === 'lookup') {
        document.getElementById('app-title').textContent = 'DNS Record Lookup';
        document.getElementById('app-subtitle').textContent = 'Enter a domain to see its live email authentication records.';
        document.getElementById('mainBtn').querySelector('#btnText').textContent = 'Lookup Domain';
        document.getElementById('esp-selection').classList.add('hidden');
    } else {
        document.getElementById('app-title').textContent = 'Setup Email Authentication';
        document.getElementById('app-subtitle').textContent = 'Check your domain and generate the necessary records for your ESP.';
        document.getElementById('mainBtn').querySelector('#btnText').textContent = 'Check DNS';
        document.getElementById('esp-selection').classList.remove('hidden');
    }
    resetApp(true);
}

function handleMainButtonClick() {
    const state = document.getElementById('mainBtn').dataset.state || 'initial';
    if (state === 'initial') performDnsQuery();
    else handleGenerateRecords();
}

async function performDnsQuery() {
    clearPreviousResults();
    const domain = document.getElementById('domain').value;
    if (!domain) { alert('Please enter a valid domain name.'); return; }
    currentDomain = domain;

    const mainBtn = document.getElementById('mainBtn'), loader = document.getElementById('loader'), resultsSection = document.getElementById('results-section');
    mainBtn.disabled = true;
    loader.classList.remove('hidden');
    resultsSection.classList.remove('hidden');

    try {
        const response = await fetch(`/api/dns-query?domain=${domain}`);
        if (!response.ok) throw new Error(`Status: ${response.status} (${response.statusText})`);
        const data = await response.json();
        lastQueryData = data; // FIX: Store the raw data globally

        const spfRecord = data.txt.find(r => r.startsWith('v=spf1'));
        const currentESP = ESP_CONFIG[selectedESP];
        const dmarcRecord = data.dmarc.find(r => r.startsWith('v=DMARC1'));

        // Only update status items in lookup mode (where status grid exists)
        if (appMode === 'lookup') {
            updateStatusItem('mx', data.mx.length > 0, 'MX Records Found', 'No MX Records Found');
            const hasEspSpf = spfRecord && currentESP.spfIncludes.some(include => spfRecord.includes(include));
            updateSpfStatus(spfRecord, hasEspSpf);
            updateStatusItem('dmarc', !!dmarcRecord, 'DMARC Record Found', 'No DMARC Record Found');
        }

        // --- Improved Card Layout for Setup ---
        const resultsSection = document.getElementById('results-section');
        if (resultsSection) resultsSection.innerHTML = '';
        if (appMode === 'setup') {
            // SPF Card
            const spfCard = document.createElement('div');
            spfCard.className = 'record-card';
            spfCard.innerHTML = `<h3>SPF Record</h3>
                <div class="dns-output-parsed">${spfRecord ? createPillHtml(spfRecord, 'spf') : 'No SPF record found.'}</div>`;
            resultsSection.appendChild(spfCard);

            // DKIM Card
            const currentESP = ESP_CONFIG[selectedESP];
            const dkimCard = document.createElement('div');
            dkimCard.className = 'record-card';
            dkimCard.innerHTML = `<h3>DKIM Record</h3>
                <div id="dkim-setup-group">
                    <p class="esp-instructions">${currentESP.dkimInstructions}</p>
                    <label for="dkimSelector">${currentESP.name} DKIM Selector</label>
                    <div class="dkim-lookup-group">
                        <input type="text" id="dkimSelector" value="${currentESP.defaultSelector}" placeholder="Enter DKIM selector">
                        <button id="dkimLookupBtn">Auto-Lookup</button>
                    </div>
                    ${currentESP.alternativeSelectors ? `<p class="selector-suggestions"><small>Common selectors: ${[currentESP.defaultSelector, ...currentESP.alternativeSelectors].join(', ')}</small></p>` : ''}
                    <div id="dkimLookupResult" class="dkim-result-text"></div>
                    <label for="dkimValue">Or paste ${currentESP.name} DKIM value:</label>
                    <textarea id="dkimValue" rows="4" placeholder="Paste the full DKIM value from your ${currentESP.name} account here."></textarea>
                </div>`;
            resultsSection.appendChild(dkimCard);

            // DMARC Card
            const dmarcCard = document.createElement('div');
            dmarcCard.className = 'record-card';
            dmarcCard.innerHTML = `<h3>DMARC Record</h3>
                <div class="dns-output-parsed">${dmarcRecord ? createPillHtml(dmarcRecord, 'dmarc') : 'No DMARC record found.'}</div>`;
            resultsSection.appendChild(dmarcCard);

            // Re-attach DKIM event listeners
            dkimCard.querySelector('#dkimLookupBtn').addEventListener('click', handleDkimLookup);
        } else {
            // Lookup mode: simplified display
            if (spfRecord) {
                const spfCard = document.createElement('div');
                spfCard.className = 'record-card';
                spfCard.innerHTML = `<h3>SPF Record</h3><div class="dns-output-parsed">${createPillHtml(spfRecord, 'spf')}</div>`;
                resultsSection.appendChild(spfCard);
            }

            if (dmarcRecord) {
                const dmarcCard = document.createElement('div');
                dmarcCard.className = 'record-card';
                dmarcCard.innerHTML = `<h3>DMARC Record</h3><div class="dns-output-parsed">${createPillHtml(dmarcRecord, 'dmarc')}</div>`;
                resultsSection.appendChild(dmarcCard);
            }
        }

        if (appMode === 'lookup') {
            const switchBtn = document.getElementById('switchToSetupBtn');
            if (switchBtn) switchBtn.classList.remove('hidden');
            if (mainBtn) mainBtn.style.display = 'none';
        } else {
            if (mainBtn) {
                mainBtn.dataset.state = 'dnsChecked';
                const btnText = mainBtn.querySelector('#btnText');
                const btnIcon = mainBtn.querySelector('#btnIcon');
                if (btnText) btnText.textContent = 'Generate Final Records';
                if (btnIcon) btnIcon.classList.remove('hidden');
            }
        }
    } catch (error) {
        const errorBox = document.getElementById('error-box');
        if (errorBox) {
            errorBox.textContent = `Error: ${error.message}`;
            errorBox.classList.remove('hidden');
        }
        if (resultsSection) resultsSection.classList.add('hidden');
    } finally {
        if (mainBtn) mainBtn.disabled = false;
        if (loader) loader.classList.add('hidden');
    }
}

async function handleDkimLookup() {
    const domainInput = document.getElementById('domain');
    const selectorInput = document.getElementById('dkimSelector');
    const resultEl = document.getElementById('dkimLookupResult');
    const dkimValueTextarea = document.getElementById('dkimValue');

    if (!domainInput || !selectorInput || !resultEl || !dkimValueTextarea) {
        console.error('DKIM lookup elements not found');
        return;
    }

    const domain = domainInput.value;
    const selector = selectorInput.value;
    if (!selector) { alert('Please enter a DKIM selector.'); return; }

    resultEl.textContent = 'Looking up...';
    resultEl.className = 'dkim-result-text';

    const currentESP = ESP_CONFIG[selectedESP];
    const selectorsToTry = [selector];

    // For Constant Contact, also try alternative selectors
    if (selectedESP === 'constantcontact' && currentESP.alternativeSelectors) {
        selectorsToTry.push(...currentESP.alternativeSelectors.filter(s => s !== selector));
    }

    let found = false;
    for (const testSelector of selectorsToTry) {
        try {
            const response = await fetch(`/api/dkim-lookup?domain=${domain}&selector=${testSelector}`);
            const data = await response.json();
            if (response.ok) {
                if (dkimValueTextarea) dkimValueTextarea.value = data.record[0];
                if (resultEl) {
                    resultEl.textContent = `✅ DKIM record found with selector "${testSelector}"!`;
                    resultEl.classList.add('success');
                }

                // Update the input field with the working selector
                const selectorField = document.getElementById('dkimSelector');
                if (selectorField) selectorField.value = testSelector;
                found = true;
                break;
            }
        } catch (e) {
            // Continue to next selector
        }
    }

    if (!found && resultEl) {
        resultEl.textContent = `❌ No DKIM record found. Try checking your ${currentESP.name} account for the correct selector, then paste the value below.`;
        resultEl.classList.add('error');
    }
}

function handleGenerateRecords() {
    const dkimValue = document.getElementById('dkimValue').value;
    if (!dkimValue) { alert('Please lookup or paste a DKIM value to generate the records.'); return; }

    document.getElementById('app-container').classList.add('moved-left');
    const generatedContainer = document.createElement('div');
    generatedContainer.className = 'container generated-records';

    // Use the stored data and current ESP configuration
    const spfRecordString = lastQueryData ? lastQueryData.txt.find(r => r.startsWith('v=spf1')) : null;
    const currentESP = ESP_CONFIG[selectedESP];
    const hasEspSpf = spfRecordString && currentESP.spfIncludes.some(include => spfRecordString.includes(include));
    const hasDmarc = lastQueryData && lastQueryData.dmarc.length > 0;
    const domain = document.getElementById('domain').value;

    generatedContainer.innerHTML = `<h2>Email Configuration for ${currentESP.name}</h2>
        ${generateSpfCard(spfRecordString, hasEspSpf)}
        ${generateDkimCard(domain, dkimValue)}
        ${generateDmarcCard(domain, hasDmarc)}
        <button id="resetBtnProminent" class="reset-btn-prominent">Start Over</button>`;

    document.querySelector('.page-wrapper').appendChild(generatedContainer);
    document.getElementById('mainBtn').disabled = true;

    generatedContainer.querySelectorAll('.copy-btn').forEach(button => {
        button.addEventListener('click', (e) => copyToClipboard(e.currentTarget.dataset.copy, e.currentTarget));
    });
    generatedContainer.querySelector('#resetBtnProminent').addEventListener('click', () => resetApp(false));
}

// --- UI Generation & Helpers ---
function createPillHtml(recordString, type) {
    const parts = recordString.replace(/"/g, '').split(/;\s*|\s+/);
    return parts.filter(part => part).map(part => {
        let pillType = 'unknown';
        if (type === 'spf') {
            if (part.startsWith('v=')) pillType = 'version';
            else if (part.startsWith('include:')) pillType = 'include';
            else if (part.startsWith('ip4:') || part.startsWith('ip6:')) pillType = 'ip';
            else if (part.endsWith('all')) pillType = 'all';

            // Check for ESP-specific SPF includes
            let espClass = '';

            // Check Moosend includes
            if (ESP_CONFIG.moosend.spfIncludes.some(include => part.includes(include.replace('include:', '')))) {
                espClass = ' moosend-spf';
            }
            // Check Constant Contact includes  
            else if (ESP_CONFIG.constantcontact.spfIncludes.some(include => part.includes(include.replace('include:', '')))) {
                espClass = ' cc-spf';
            }

            return `<span class="dns-pill ${pillType}${espClass}">${part}</span>`;
        } else {
            if (part.startsWith('v=')) pillType = 'version';
            else if (part.startsWith('p=')) pillType = 'dmarc-policy';
            else if (part.startsWith('k=')) pillType = 'dkim-tag';
            else pillType = 'dmarc-tag';
            return `<span class="dns-pill ${pillType}">${part}</span>`;
        }
    }).join('');
}
function generateSpfCard(existingSpf, hasEspSpf) {
    const currentESP = ESP_CONFIG[selectedESP];
    let instruction, value;
    const tooltip = `<span class="tooltip-wrapper"><i class="far fa-question-circle"></i><span class="tooltip-text">An SPF (Sender Policy Framework) record lists all the servers authorized to send email on behalf of your domain. This helps prevent spammers from spoofing your domain.</span></span>`;

    if (hasEspSpf) {
        instruction = `Your SPF record is already correctly configured for ${currentESP.name}.`;
        value = existingSpf;
    }
    else if (existingSpf) {
        instruction = `Your domain has an SPF record, but it's missing the ${currentESP.name} value. **Update your existing record** to match the value below.`;
        const parts = existingSpf.split(' ');
        if (!currentESP.spfIncludes.some(include => parts.includes(include))) {
            parts.splice(parts.length - 1, 0, currentESP.spfInclude);
        }
        value = parts.join(' ');
    }
    else {
        instruction = "Your domain does not have an SPF record. Create a new TXT record with the following details:";
        value = `v=spf1 ${currentESP.spfInclude} ~all`;
    }
    return `<div class="record-card"><h3>SPF Record</h3><p class="instruction">${instruction}${tooltip}</p><div class="record-entry"><span class="record-label">Host</span><span class="record-value">@</span><button class="copy-btn" data-copy="@" title="Copy"><i class="far fa-copy"></i></button></div><div class="record-entry"><span class="record-label">Value</span><div class="dns-output-parsed">${createPillHtml(value, 'spf')}</div><button class="copy-btn" data-copy="${value}" title="Copy"><i class="far fa-copy"></i></button></div></div>`;
}
function generateDkimCard(domain, dkimValue) {
    const currentESP = ESP_CONFIG[selectedESP];
    const host = `${currentESP.defaultSelector}._domainkey`;
    const tooltip = `<span class="tooltip-wrapper"><i class="far fa-question-circle"></i><span class="tooltip-text">A DKIM (DomainKeys Identified Mail) record adds a digital signature to your emails, allowing receiving servers to verify that the email was actually sent by you and hasn't been tampered with.</span></span>`;
    return `<div class="record-card"><h3>DKIM Record</h3><p class="instruction">Add this TXT record to enable ${currentESP.name} to digitally sign your emails.${tooltip}</p><div class="record-entry"><span class="record-label">Host</span><span class="record-value">${host}</span><button class="copy-btn" data-copy="${host}" title="Copy"><i class="far fa-copy"></i></button></div><div class="record-entry"><span class="record-label">Value</span><div class="dns-output-parsed">${createPillHtml(dkimValue, 'dkim')}</div><button class="copy-btn" data-copy="${dkimValue}" title="Copy"><i class="far fa-copy"></i></button></div></div>`;
}
function generateDmarcCard(domain, hasDmarc) {
    if (hasDmarc) return '';
    const host = `_dmarc`; const value = `v=DMARC1; p=none;`;
    const tooltip = `<span class="tooltip-wrapper"><i class="far fa-question-circle"></i><span class="tooltip-text">A DMARC record tells receiving mail servers what to do with emails that fail SPF or DKIM checks (e.g., do nothing, quarantine, or reject). It also enables reporting on email activity.</span></span>`;
    return `<div class="record-card"><h3>DMARC Record (Recommended)</h3><p class="instruction">Your domain is missing a DMARC record. We highly recommend adding one to improve security.${tooltip}</p><div class="record-entry"><span class="record-label">Host</span><span class="record-value">${host}</span><button class="copy-btn" data-copy="${host}" title="Copy"><i class="far fa-copy"></i></button></div><div class="record-entry"><span class="record-label">Value</span><div class="dns-output-parsed">${createPillHtml(value, 'dmarc')}</div><button class="copy-btn" data-copy="${value}" title="Copy"><i class="far fa-copy"></i></button></div></div>`;
}

function resetApp(softReset = false) {
    if (!softReset) {
        currentDomain = '';
        lastQueryData = null; // Also clear the stored data on a full reset
        selectedESP = 'moosend'; // Reset ESP to default
        const espSelect = document.getElementById('espSelect');
        if (espSelect) espSelect.value = selectedESP;
    }

    const domainInput = document.getElementById('domain');
    if (domainInput) domainInput.value = currentDomain;

    const errorBox = document.getElementById('error-box');
    if (errorBox) errorBox.classList.add('hidden');

    const resultsSection = document.getElementById('results-section');
    if (resultsSection) resultsSection.classList.add('hidden');

    const mainBtn = document.getElementById('mainBtn');
    if (mainBtn) {
        mainBtn.style.display = 'block';
        mainBtn.disabled = false;
        mainBtn.dataset.state = 'initial';
    }

    const btnIcon = document.getElementById('btnIcon');
    if (btnIcon) btnIcon.classList.add('hidden');
    clearPreviousResults();

    if (softReset) {
        const btnText = appMode === 'lookup' ? 'Lookup Domain' : 'Check DNS';
        mainBtn.querySelector('#btnText').textContent = btnText;
    } else {
        document.getElementById('welcome-screen').classList.remove('hidden');
        document.getElementById('app-container').classList.add('hidden');
    }
}
function clearPreviousResults() {
    const appContainer = document.getElementById('app-container');
    if (appContainer) appContainer.classList.remove('moved-left');

    const generatedContainer = document.querySelector('.generated-records');
    if (generatedContainer) generatedContainer.remove();
}
function copyToClipboard(text, buttonElement) {
    navigator.clipboard.writeText(text).then(() => {
        const originalIcon = buttonElement.innerHTML;
        buttonElement.innerHTML = `<i class="fas fa-check" style="color: green;"></i>`;
        setTimeout(() => { buttonElement.innerHTML = originalIcon; }, 2000);
    }).catch(err => console.error('Failed to copy text: ', err));
}
function updateStatusItem(type, isValid, validText, invalidText, statusClass = '') {
    const statusEl = document.getElementById(`${type}-status`);
    const iconEl = document.getElementById(`${type}-status-icon`);
    const textEl = document.getElementById(`${type}-status-text`);

    if (!statusEl || !iconEl || !textEl) {
        // Elements don't exist (probably in setup mode), skip update
        return;
    }

    statusEl.className = `status-item ${statusClass || (isValid ? 'valid' : 'invalid')}`;
    iconEl.className = `fas ${isValid ? 'fa-check-circle' : 'fa-times-circle'}`;
    textEl.textContent = isValid ? validText : invalidText;
}
function updateSpfStatus(spfRecord, hasEspSpf) {
    const currentESP = ESP_CONFIG[selectedESP];
    if (hasEspSpf) {
        updateStatusItem('spf', true, `SPF includes ${currentESP.name}`);
    } else if (spfRecord) {
        updateStatusItem('spf', false, `SPF needs ${currentESP.name} value`, null, 'warning');
        const spfStatusIcon = document.getElementById('spf-status-icon');
        if (spfStatusIcon) spfStatusIcon.className = 'fas fa-exclamation-triangle';
    } else {
        updateStatusItem('spf', false, 'No SPF Record Found');
    }
}