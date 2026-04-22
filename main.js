document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const step1 = document.getElementById('step-1');
    const step2 = document.getElementById('step-2');
    const stepResult = document.getElementById('step-result');
    const progressBar = document.getElementById('progress-bar');
    const btnNext = document.getElementById('btn-next');
    const btnPrev = document.getElementById('btn-prev');
    const form = document.getElementById('prediction-form');
    const errorAlert = document.getElementById('error-alert');
    const submitLoader = document.getElementById('submit-loader');
    
    // Indicators
    const ind1 = document.getElementById('step-1-indicator');
    const ind2 = document.getElementById('step-2-indicator');
    const ind3 = document.getElementById('step-3-indicator');

    // Result Elements
    const resultTitle = document.getElementById('result-title');
    const resultMessage = document.getElementById('result-message');
    const btnReset = document.getElementById('btn-reset');
    const riskIcon = document.getElementById('risk-icon');
    let riskChart = null;

    // Handle Next
    btnNext.addEventListener('click', () => {
        // Basic validation for Step 1
        const s1Inputs = step1.querySelectorAll('input[required]');
        let valid = true;
        s1Inputs.forEach(input => {
            if (!input.value) {
                valid = false;
                input.classList.add('border-red-500');
            } else {
                input.classList.remove('border-red-500');
            }
        });

        if (!valid) {
            errorAlert.classList.remove('hidden');
            return;
        }
        errorAlert.classList.add('hidden');

        // Transition to Step 2
        step1.classList.remove('active');
        step1.classList.add('exit-left');
        
        setTimeout(() => {
            step1.style.display = 'none';
            step1.classList.remove('exit-left');
            
            step2.style.display = 'block';
            setTimeout(() => {
                step2.classList.add('active');
            }, 50);
        }, 400);

        // Update Progress
        progressBar.style.width = '66%';
        ind1.classList.remove('text-sky-400');
        ind1.classList.add('text-slate-400');
        ind2.classList.remove('text-slate-400');
        ind2.classList.add('text-sky-400');
    });

    // Handle Prev
    btnPrev.addEventListener('click', () => {
        step2.classList.remove('active');
        
        setTimeout(() => {
            step2.style.display = 'none';
            
            step1.style.display = 'block';
            setTimeout(() => {
                step1.classList.add('active');
            }, 50);
        }, 400);

        // Update Progress
        progressBar.style.width = '33%';
        ind2.classList.remove('text-sky-400');
        ind2.classList.add('text-slate-400');
        ind1.classList.remove('text-slate-400');
        ind1.classList.add('text-sky-400');
    });

    // Handle Submit
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Show loader
        submitLoader.classList.remove('hidden');
        errorAlert.classList.add('hidden');

        const formData = new FormData(form);

        try {
            const response = await fetch('/predict', {
                method: 'POST',
                body: formData,
                headers: {
                    'X-Requested-With': 'XMLHttpRequest'
                }
            });

            const result = await response.json();
            
            if (response.ok && result.success) {
                showResults(result);
            } else if (response.status === 401) {
                window.location.href = result.redirect;
            } else {
                throw new Error(result.error || 'Prediction failed');
            }
        } catch (error) {
            errorAlert.querySelector('span').textContent = error.message;
            errorAlert.classList.remove('hidden');
            submitLoader.classList.add('hidden');
        }
    });

    function showResults(data) {
        // Transition to results step
        step2.classList.remove('active');
        
        setTimeout(() => {
            step2.style.display = 'none';
            
            stepResult.style.display = 'block';
            setTimeout(() => {
                stepResult.classList.add('active');
                document.querySelector('#step-result .w-48.h-48.relative').classList.add('zoom-in');
            }, 50);
        }, 400);

        progressBar.style.width = '100%';
        ind2.classList.remove('text-sky-400');
        ind2.classList.add('text-slate-400');
        ind3.classList.remove('text-slate-400');
        ind3.classList.add('text-sky-400');

        // Populate printable inputs (null-safe for cached HTML)
        const printInputsList = document.getElementById('print-inputs-list');
        if (printInputsList) {
            printInputsList.innerHTML = '';
            const formDataObj = new FormData(form);
            for (let [key, value] of formDataObj.entries()) {
                const formattedKey = key.replace(/([A-Z])/g, ' $1').trim();
                printInputsList.innerHTML += `<div><span class="text-gray-500">${formattedKey}:</span> ${value}</div>`;
            }
        }

        // Update UI based on risk
        const isHigh = data.is_high_risk;
        const color = isHigh ? '#ef4444' : '#10b981'; // red for high, emerald for low
        
        resultTitle.textContent = data.prediction_text;
        resultTitle.className = `text-3xl font-bold mb-3 tracking-tight ${isHigh ? 'text-red-400' : 'text-emerald-400'}`;
        
        resultMessage.textContent = isHigh 
            ? "Based on the provided metrics, our model has detected patterns consistent with a higher risk of health complications. We strongly recommend consulting a healthcare professional."
            : "The provided metrics indicate a standard, low-risk profile. Continue maintaining a balanced lifestyle and regular check-ups.";

        // Icon
        if (isHigh) {
            riskIcon.className = "w-12 h-12 rounded-full flex items-center justify-center bg-red-500/20 text-red-400 z-10 block";
            riskIcon.innerHTML = `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>`;
        } else {
            riskIcon.className = "w-12 h-12 rounded-full flex items-center justify-center bg-emerald-500/20 text-emerald-400 z-10 block";
            riskIcon.innerHTML = `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>`;
        }

        renderChart(Math.round(data.probability), color);

        // Render personalized recommendations
        const recContainer = document.getElementById('recommendations-container');
        const recList = document.getElementById('recommendations-list');
        
        if (data.recommendations && data.recommendations.length > 0) {
            recContainer.classList.remove('hidden');
            recList.innerHTML = '';
            
            data.recommendations.forEach((rec, index) => {
                let colorClasses = '';
                let bgClasses = '';
                
                if (rec.severity === 'red') {
                    colorClasses = 'text-red-400 border-red-500/50';
                    bgClasses = 'bg-red-500/10';
                } else if (rec.severity === 'yellow') {
                    colorClasses = 'text-amber-400 border-amber-500/50';
                    bgClasses = 'bg-amber-500/10';
                } else {
                    colorClasses = 'text-emerald-400 border-emerald-500/50';
                    bgClasses = 'bg-emerald-500/10';
                }
                
                let iconSvg = '';
                if (rec.icon === 'weight') {
                    iconSvg = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3"></path></svg>`;
                } else if (rec.icon === 'blood') {
                    iconSvg = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"></path></svg>`;
                } else if (rec.icon === 'heart') {
                    iconSvg = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path></svg>`;
                } else {
                    iconSvg = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>`;
                }

                const cardHtml = `
                    <div class="glass-panel p-4 rounded-xl border-l-4 ${colorClasses} slide-up flex gap-4 items-start" style="animation-delay: ${index * 0.1}s;">
                        <div class="flex-shrink-0 w-10 h-10 rounded-full ${bgClasses} ${colorClasses.split(' ')[0]} flex items-center justify-center">
                            ${iconSvg}
                        </div>
                        <div>
                            <div class="flex items-center gap-2 mb-1">
                                <h4 class="text-white font-medium">${rec.title}</h4>
                                <span class="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">${rec.category}</span>
                            </div>
                            <p class="text-sm text-slate-400">${rec.text}</p>
                        </div>
                    </div>
                `;
                recList.insertAdjacentHTML('beforeend', cardHtml);
            });
        } else {
            recContainer.classList.add('hidden');
        }
    }

    function renderChart(probability, colorStyle) {
        const ctx = document.getElementById('resultChart').getContext('2d');
        
        if (riskChart) {
            riskChart.destroy();
        }

        // Create Gradient based on canvas size
        let gradient = ctx.createLinearGradient(0, 0, 200, 0); 
        gradient.addColorStop(0, '#10b981'); // Green
        gradient.addColorStop(0.5, '#f59e0b'); // Yellow
        gradient.addColorStop(1, '#ef4444'); // Red

        riskChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [probability, 100 - probability],
                    backgroundColor: [gradient, 'rgba(255, 255, 255, 0.05)'],
                    borderWidth: 0,
                    circumference: 270,
                    rotation: 225,
                    cutout: '80%'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    tooltip: { enabled: false },
                    legend: { display: false }
                },
                animation: {
                    animateScale: true,
                    animateRotate: true,
                    duration: 1500,
                    easing: 'easeOutQuart'
                }
            },
            plugins: [{
                id: 'textCenter',
                beforeDraw: function(chart) {
                    var width = chart.width,
                        height = chart.height,
                        ctx = chart.ctx;
                    
                    ctx.restore();
                    var fontSize = (height / 120).toFixed(2);
                    ctx.font = "bold " + fontSize + "em Inter";
                    ctx.textBaseline = "middle";
                    ctx.fillStyle = "white";

                    var text = probability + "%",
                        textX = Math.round((width - ctx.measureText(text).width) / 2),
                        // Adjust Y specifically since there is a cutout and an icon below
                        textY = height / 2 - 35;

                    ctx.fillText(text, textX, textY);
                    
                    // Add "Risk level" label
                    ctx.font = "normal 0.8em Inter";
                    ctx.fillStyle = "#94a3b8"; // text-slate-400
                    var text2 = "Probability",
                        text2X = Math.round((width - ctx.measureText(text2).width) / 2),
                        text2Y = height / 2 - 15;
                    ctx.fillText(text2, text2X, text2Y);
                    
                    ctx.save();
                }
            }]
        });
    }

    // Reset button
    btnReset.addEventListener('click', () => {
        // Smooth reset animation
        stepResult.classList.remove('active');
        stepResult.classList.add('exit-left');
        document.querySelector('#step-result .w-48.h-48.relative').classList.remove('zoom-in');
        
        setTimeout(() => {
            stepResult.style.display = 'none';
            stepResult.classList.remove('exit-left');
            
            form.reset();
            submitLoader.classList.add('hidden');
            
            document.getElementById('recommendations-container').classList.add('hidden');
            
            step1.style.display = 'block';
            setTimeout(() => {
                step1.classList.add('active');
            }, 50);
        }, 400);

        progressBar.style.width = '33%';
        ind3.classList.remove('text-sky-400');
        ind3.classList.add('text-slate-400');
        ind1.classList.remove('text-slate-400');
        ind1.classList.add('text-sky-400');
    });

    // Print/Download feature
    document.getElementById('btn-download').addEventListener('click', () => {
        window.print();
    });

    // --- History Feature Logic ---
    const btnOpenHistory = document.getElementById('btn-open-history');
    const btnCloseHistory = document.getElementById('btn-close-history');
    const historyModal = document.getElementById('history-modal');
    const historyModalContent = document.getElementById('history-modal-content');
    const historyOverlay = document.getElementById('history-overlay');
    const historyList = document.getElementById('history-list');
    const historyDateFilter = document.getElementById('history-date-filter');
    const historyRiskFilter = document.getElementById('history-risk-filter');
    const btnClearHistory = document.getElementById('btn-clear-history');
    
    let allHistoryData = [];

    // Open Modal
    if (btnOpenHistory) {
        btnOpenHistory.addEventListener('click', () => {
            historyModal.classList.remove('hidden');
            // trigger animation
            setTimeout(() => {
                historyOverlay.classList.remove('opacity-0');
                historyModalContent.classList.remove('opacity-0', 'translate-y-full', 'md:translate-y-8', 'md:scale-95');
            }, 10);
            fetchHistory();
        });
    }

    // Close Modal
    function closeHistoryModal() {
        historyOverlay.classList.add('opacity-0');
        historyModalContent.classList.add('opacity-0', 'translate-y-full', 'md:translate-y-8', 'md:scale-95');
        setTimeout(() => {
            historyModal.classList.add('hidden');
        }, 300);
    }

    if (btnCloseHistory) btnCloseHistory.addEventListener('click', closeHistoryModal);
    if (historyOverlay) historyOverlay.addEventListener('click', closeHistoryModal);

    // Fetch History
    async function fetchHistory() {
        historyList.innerHTML = `<div class="flex flex-col items-center justify-center py-12 text-slate-500"><span class="loader mb-4 border-slate-600 border-t-sky-400"></span>Loading history...</div>`;
        try {
            const res = await fetch('/history');
            const data = await res.json();
            if (data.success) {
                allHistoryData = data.history;
                renderHistoryList();
            } else {
                throw new Error("Failed to load");
            }
        } catch (e) {
            historyList.innerHTML = `<div class="text-center py-8 text-red-400">Error loading history.</div>`;
        }
    }

    // Render History
    function renderHistoryList() {
        const dateFilter = historyDateFilter.value;
        const riskFilter = historyRiskFilter.value;

        let filtered = allHistoryData.filter(item => {
            let match = true;
            if (dateFilter) {
                const itemDate = new Date(item.date).toISOString().split('T')[0];
                if (itemDate !== dateFilter) match = false;
            }
            if (riskFilter !== 'all') {
                if (item.risk_level !== riskFilter) match = false;
            }
            return match;
        });

        if (filtered.length === 0) {
            historyList.innerHTML = `
                <div class="flex flex-col items-center justify-center py-16 text-slate-500">
                    <svg class="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    <p>No history available.</p>
                </div>`;
            return;
        }

        historyList.innerHTML = '';
        filtered.forEach((item, index) => {
            // Colors
            let riskColor = 'text-emerald-400';
            let bgLight = 'bg-emerald-500/10';
            let borderLeft = 'border-emerald-500/50';
            if (item.risk_level === 'High') {
                riskColor = 'text-red-400';
                bgLight = 'bg-red-500/10';
                borderLeft = 'border-red-500/50';
            } else if (item.risk_level === 'Medium') {
                riskColor = 'text-amber-400';
                bgLight = 'bg-amber-500/10';
                borderLeft = 'border-amber-500/50';
            }

            const formattedDate = new Date(item.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

            const card = document.createElement('div');
            card.className = `glass-panel p-4 rounded-xl border-l-4 ${borderLeft} slide-up flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center`;
            card.style.animationDelay = `${index * 0.05}s`;
            
            card.innerHTML = `
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg ${bgLight} ${riskColor} shrink-0">
                        ${item.risk_percentage}%
                    </div>
                    <div>
                        <h4 class="text-white font-medium mb-1">${item.summary}</h4>
                        <div class="flex items-center gap-3 text-xs text-slate-400">
                            <span class="flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg> ${formattedDate}</span>
                            <span class="${riskColor} font-semibold">${item.risk_level} Risk</span>
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                    <button type="button" class="btn-view-details flex-1 sm:flex-none text-xs font-semibold px-3 py-2 rounded-lg bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 transition-colors">
                        View Details
                    </button>
                    <button type="button" class="btn-delete-item p-2 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors" title="Delete">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                </div>
            `;

            // View Details Action
            card.querySelector('.btn-view-details').addEventListener('click', () => {
                closeHistoryModal();
                // Reconstruct data payload for showResults
                const rehydratedData = {
                    is_high_risk: item.risk_percentage >= 75,
                    prediction_text: item.summary,
                    probability: item.risk_percentage,
                    recommendations: item.recommendations
                };
                
                // Repopulate form inputs so "Save Report" works perfectly
                if(item.inputs) {
                    Object.keys(item.inputs).forEach(key => {
                        const inputEl = document.getElementById(key);
                        if (inputEl) inputEl.value = item.inputs[key];
                    });
                }

                // Show Results UI
                document.getElementById('step-1').style.display = 'none';
                document.getElementById('step-1').classList.remove('active');
                document.getElementById('step-2').style.display = 'none';
                document.getElementById('step-2').classList.remove('active');
                
                progressBar.style.width = '100%';
                ind1.classList.remove('text-sky-400');
                ind1.classList.add('text-slate-400');
                ind2.classList.remove('text-sky-400');
                ind2.classList.add('text-slate-400');
                ind3.classList.remove('text-slate-400');
                ind3.classList.add('text-sky-400');
                
                showResults(rehydratedData);
            });

            // Delete Action
            card.querySelector('.btn-delete-item').addEventListener('click', async () => {
                if(confirm("Delete this record?")) {
                    await fetch('/history/' + item.id, { method: 'DELETE' });
                    fetchHistory();
                }
            });

            historyList.appendChild(card);
        });
    }

    if (historyDateFilter) historyDateFilter.addEventListener('change', renderHistoryList);
    if (historyRiskFilter) historyRiskFilter.addEventListener('change', renderHistoryList);

    // Clear All
    if (btnClearHistory) {
        btnClearHistory.addEventListener('click', async () => {
            if(allHistoryData.length > 0 && confirm("Are you sure you want to clear ALL history? This cannot be undone.")) {
                await fetch('/history/clear', { method: 'DELETE' });
                fetchHistory();
            }
        });
    }
});
