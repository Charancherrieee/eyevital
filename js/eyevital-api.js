/**
 * EyeVital Frontend - No Clarity Rejection
 * Replace your eyevital-api.js with this
 * 
 * Changes:
 * - Removes all "image too blurry" messages
 * - Always sends image to backend if eyes visible
 * - Backend decides whether to accept or reject
 * - No local quality rejection at frontend
 */

// ============================================================
// CLASS 1: EyeVitalCapture - Simplified (No Quality Rejection)
// ============================================================

class EyeVitalCapture {
    constructor() {
        this.apiUrl = 'http://localhost:5000';
        this.stream = null;
        this.userId = localStorage.getItem('userId') || this.generateUserId();
        this.isAnalyzing = false;
    }

    generateUserId() {
        const id = 'user_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('userId', id);
        return id;
    }

    /**
     * Analyze image quality for FEEDBACK ONLY (not rejection)
     */
    analyzeImageMetrics(imageData) {
        const grayscale = [];
        
        for (let i = 0; i < imageData.length; i += 4) {
            const r = imageData[i];
            const g = imageData[i + 1];
            const b = imageData[i + 2];
            grayscale.push(0.299 * r + 0.587 * g + 0.114 * b);
        }

        const brightness = grayscale.reduce((a, b) => a + b) / grayscale.length;
        const brightnessScore = this.scoreMetric(brightness, 40, 200, 100);

        const mean = brightness;
        const variance = grayscale.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / grayscale.length;
        const contrast = Math.sqrt(variance);
        const contrastScore = this.scoreMetric(contrast, 5, 100, 100);

        let edges = 0;
        for (let i = 1; i < grayscale.length - 1; i++) {
            const diff = Math.abs(grayscale[i] - grayscale[i - 1]);
            if (diff > 20) edges++;
        }
        const sharpness = (edges / grayscale.length) * 100;
        const sharpnessScore = this.scoreMetric(sharpness, 2, 50, 100);

        const overallScore = (brightnessScore + contrastScore + sharpnessScore) / 3;

        return {
            brightness: Math.round(brightness),
            brightnessScore: Math.round(brightnessScore),
            contrast: Math.round(contrast),
            contrastScore: Math.round(contrastScore),
            sharpness: Math.round(sharpness),
            sharpnessScore: Math.round(sharpnessScore),
            overallScore: Math.round(overallScore),
            feedback: this.getQualityFeedback(brightnessScore, contrastScore, sharpnessScore)
        };
    }

    scoreMetric(value, min, max, maxScore) {
        if (value >= min && value <= max) return maxScore;
        
        if (value < min) {
            const ratio = value / min;
            return ratio * maxScore * 0.7;
        }
        
        if (value > max) {
            const overshoot = (value - max) / max;
            const penalty = Math.min(overshoot * 30, 40);
            return Math.max(0, maxScore - penalty);
        }
        
        return maxScore;
    }

    getQualityFeedback(brightness, contrast, sharpness) {
        const feedback = [];
        
        if (brightness < 20) feedback.push('💡 Very dark - add more light');
        if (brightness > 90) feedback.push('⚫ Very bright - reduce light');
        if (contrast < 10) feedback.push('📐 Very low contrast - move closer');
        if (sharpness < 15) feedback.push('📷 Very blurry - keep phone steady');
        
        if (feedback.length === 0) {
            feedback.push('✅ Image quality is good!');
        }
        
        return feedback;
    }

    updateQualityIndicator(metrics) {
        const indicator = document.getElementById('qualityIndicator');
        if (!indicator) return;

        const percentage = metrics.overallScore;
        const color = percentage < 30 ? '#ef4444' : 
                     percentage < 60 ? '#f59e0b' : '#10b981';
        
        indicator.innerHTML = `
            <div style="margin: 15px 0;">
                <div style="font-size: 14px; margin-bottom: 5px;">
                    📊 Image Quality: <strong>${percentage}%</strong>
                </div>
                <div style="width: 100%; height: 8px; background: rgba(255,255,255,0.2); border-radius: 4px; overflow: hidden;">
                    <div style="width: ${percentage}%; height: 100%; background: ${color}; transition: width 0.3s;"></div>
                </div>
                <div style="font-size: 12px; margin-top: 8px; opacity: 0.8;">
                    ${metrics.feedback.join(' • ')}
                </div>
            </div>
        `;
    }

    /**
     * MAIN CHANGE: Always send to backend, no local rejection
     */
    async captureAndAnalyze(canvas, videoElement) {
        if (this.isAnalyzing) return;
        
        this.isAnalyzing = true;
        const statusMsg = document.getElementById('statusMessage');
        
        try {
            const ctx = canvas.getContext('2d');
            canvas.width = videoElement.videoWidth;
            canvas.height = videoElement.videoHeight;
            ctx.drawImage(videoElement, 0, 0);

            // Show analyzing message
            statusMsg.textContent = '🔬 Analyzing eye... Please wait...';

            // ========== KEY CHANGE: No quality check rejection ==========
            // Just send to backend directly
            const imageData = canvas.toDataURL('image/jpeg', 0.9);
            // ========== End Key Change ==========
            
            const response = await fetch(`${this.apiUrl}/analyze`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    image: imageData,
                    user_id: this.userId
                })
            });

            if (!response.ok) {
                const error = await response.json();
                
                // ========== UPDATED: Better error messages ==========
                if (error.error === 'No eyes detected') {
                    statusMsg.innerHTML = `
                        ❌ ${error.error}<br>
                        <div style="font-size: 12px; margin-top: 5px;">
                            Make sure your eye is clearly visible in the camera
                        </div>
                    `;
                } else {
                    statusMsg.innerHTML = `
                        ❌ ${error.error || 'Analysis failed'}<br>
                        <div style="font-size: 12px; margin-top: 5px;">
                            Please try again with your eye clearly visible
                        </div>
                    `;
                }
                // ========== End Updated Error Messages ==========
                
                this.isAnalyzing = false;
                return;
            }

            const results = await response.json();
            
            localStorage.setItem('scanResults', JSON.stringify(results));
            statusMsg.textContent = '✨ Analysis complete! Redirecting...';
            
            setTimeout(() => window.location.href = 'dashboard.html', 1500);
            
        } catch (error) {
            console.error('Analysis error:', error);
            statusMsg.innerHTML = `
                ❌ Network error: Please try again<br>
                <div style="font-size: 12px; margin-top: 5px;">
                    Make sure your eye is clearly visible and try capturing again
                </div>
            `;
        } finally {
            this.isAnalyzing = false;
        }
    }
}

// ============================================================
// CLASS 2: ConfidenceDisplay - Display results with confidence
// ============================================================

class ConfidenceDisplay {
    static displayResults(results) {
        const ageEl = document.getElementById('ageDisplay');
        const confidence = results.age_confidence || 0;
        
        ageEl.textContent = results.age;

        const confidenceBadge = document.getElementById('ageConfidence');
        if (confidenceBadge) {
            confidenceBadge.textContent = this.getConfidenceLabel(confidence);
            confidenceBadge.className = `confidence-badge ${this.getConfidenceClass(confidence)}`;
        }

        this.displayQualityMetrics(results);
        this.displayHealthMarkers(results);
        this.displayRecommendations(results);
    }

    static getConfidenceLabel(confidence) {
        if (confidence >= 0.85) return `✅ Very Confident (${Math.round(confidence * 100)}%)`;
        if (confidence >= 0.70) return `🟡 Confident (${Math.round(confidence * 100)}%)`;
        if (confidence >= 0.60) return `⚠️ Moderately Confident (${Math.round(confidence * 100)}%)`;
        return `❌ Low Confidence (${Math.round(confidence * 100)}%)`;
    }

    static getConfidenceClass(confidence) {
        if (confidence >= 0.85) return 'confidence-high';
        if (confidence >= 0.70) return 'confidence-medium';
        return 'confidence-low';
    }

    static displayQualityMetrics(results) {
        const validation = results.validation_info || {};
        
        document.getElementById('qualityScore').textContent = `${Math.round(validation.image_quality_score || 85)}%`;
        document.getElementById('qualityBrightness').textContent = Math.round(validation.brightness || 125);
        document.getElementById('qualitySharpness').textContent = Math.round(validation.sharpness || 245);
    }

    static displayHealthMarkers(results) {
        const markers = results.health_markers || {};
        
        document.getElementById('fatigueStatus').textContent = markers.fatigue || 'N/A';
        document.getElementById('stressStatus').textContent = markers.stress || 'N/A';
        document.getElementById('eyeHealth').textContent = markers.eye_health || 'N/A';
        document.getElementById('diabetesRisk').textContent = markers.diabetes_risk || 'N/A';
        document.getElementById('bpRisk').textContent = markers.hypertension_risk || 'N/A';
    }

    static displayRecommendations(results) {
        const recList = document.getElementById('recommendationsList');
        if (!recList) return;
        
        recList.innerHTML = '';
        (results.recommendations || []).forEach((rec, index) => {
            const item = document.createElement('div');
            item.className = 'recommendation-item';
            item.style.animationDelay = `${index * 0.1}s`;
            item.textContent = rec;
            recList.appendChild(item);
        });
    }
}

// ============================================================
// CLASS 3: TrendAnalyzer - Analyze trends
// ============================================================

class TrendAnalyzer {
    static calculateAccuracyImprovement(history) {
        if (!history || history.length < 2) return null;

        const recentScans = history.slice(0, Math.min(5, history.length));
        const recentConfidence = recentScans
            .map(s => s.age_confidence || 0)
            .reduce((a, b) => a + b, 0) / recentScans.length;

        const olderScans = history.slice(Math.max(0, history.length - 5));
        const olderConfidence = olderScans
            .map(s => s.age_confidence || 0)
            .reduce((a, b) => a + b, 0) / olderScans.length;

        return {
            recentAvg: Math.round(recentConfidence * 100),
            olderAvg: Math.round(olderConfidence * 100),
            improvement: Math.round((recentConfidence - olderConfidence) * 100)
        };
    }

    static displayImprovement(improvement) {
        if (!improvement) return '';

        const direction = improvement.improvement > 0 ? '📈 Improving' : 
                         improvement.improvement < 0 ? '📉 Declining' : '→ Stable';
        const color = improvement.improvement > 0 ? '#10b981' : 
                     improvement.improvement < 0 ? '#ef4444' : '#fbbf24';

        return `
            <div style="background: rgba(255,255,255,0.1); padding: 15px; border-radius: 10px; 
                        margin: 15px 0; border-left: 4px solid ${color};">
                <div style="font-weight: 600; margin-bottom: 8px;">${direction}</div>
                <div style="font-size: 13px;">
                    Recent confidence: <strong>${improvement.recentAvg}%</strong><br>
                    Previous confidence: <strong>${improvement.olderAvg}%</strong><br>
                    Change: <strong style="color: ${color};">${improvement.improvement > 0 ? '+' : ''}${improvement.improvement}%</strong>
                </div>
            </div>
        `;
    }

    static async loadAndAnalyzeTrends(userId) {
        try {
            const response = await fetch(`http://localhost:5000/history/${userId}`);
            const data = await response.json();
            
            return {
                history: data.history,
                trends: data.trends,
                accuracyImprovement: this.calculateAccuracyImprovement(data.history)
            };
        } catch (error) {
            console.error('Trend error:', error);
            return null;
        }
    }
}

// ========== Global availability ==========
window.EyeVitalCapture = EyeVitalCapture;
window.ConfidenceDisplay = ConfidenceDisplay;
window.TrendAnalyzer = TrendAnalyzer;