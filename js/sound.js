// Web Audio API で作る ピコピコ効果音と BGM（音声ファイル不要）
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.seEnabled = localStorage.getItem('skm-se') !== 'off';
        this.bgmEnabled = localStorage.getItem('skm-bgm') === 'on';
        this.bgmTimer = null;
        this.bgmStep = 0;
        this.bgmNextTime = 0;
    }

    ensureContext() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            this.ctx = new AC();
            this.master = this.ctx.createGain();
            this.master.gain.value = 0.5;
            this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        return this.ctx;
    }

    tone(freq, start, duration, { type = 'square', volume = 0.15, slideTo = null } = {}) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        if (slideTo) {
            osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
        }
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(start);
        osc.stop(start + duration + 0.02);
    }

    noise(start, duration, volume = 0.2) {
        const ctx = this.ctx;
        const length = Math.floor(ctx.sampleRate * duration);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        }
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = volume;
        src.buffer = buffer;
        src.connect(gain);
        gain.connect(this.master);
        src.start(start);
    }

    // 音符列を鳴らす: [[周波数, 長さ(秒)], ...]
    melody(notes, opts = {}) {
        let t = this.ctx.currentTime + 0.01;
        notes.forEach(([freq, len]) => {
            if (freq) this.tone(freq, t, len * 0.95, opts);
            t += len;
        });
    }

    play(name) {
        if (!this.seEnabled || !this.ensureContext()) return;
        const now = this.ctx.currentTime + 0.01;
        const N = SoundEngine.NOTES;
        switch (name) {
            case 'tap':
                this.tone(880, now, 0.06, { volume: 0.08 });
                break;
            case 'start':
                this.melody([[N.C5, 0.08], [N.E5, 0.08], [N.G5, 0.08], [N.C6, 0.2]], { volume: 0.12 });
                break;
            case 'appear':
                this.tone(200, now, 0.18, { type: 'triangle', slideTo: 600, volume: 0.15 });
                break;
            case 'slash':
                this.noise(now, 0.12, 0.25);
                this.tone(1200, now, 0.12, { type: 'sawtooth', slideTo: 300, volume: 0.06 });
                break;
            case 'correct':
                this.melody([[N.E5, 0.07], [N.G5, 0.07], [N.C6, 0.07], [N.E6, 0.16]], { volume: 0.12 });
                break;
            case 'defeat':
                this.tone(600, now, 0.35, { type: 'square', slideTo: 80, volume: 0.08 });
                this.noise(now + 0.05, 0.3, 0.12);
                break;
            case 'combo':
                this.melody([[N.G5, 0.05], [N.B5, 0.05], [N.D6, 0.05], [N.G6, 0.12]], { type: 'triangle', volume: 0.14 });
                break;
            case 'wrong':
                this.tone(330, now, 0.18, { type: 'triangle', slideTo: 220, volume: 0.15 });
                this.tone(260, now + 0.16, 0.25, { type: 'triangle', slideTo: 160, volume: 0.15 });
                break;
            case 'hurt':
                this.noise(now, 0.2, 0.3);
                this.tone(150, now, 0.25, { type: 'sawtooth', slideTo: 60, volume: 0.1 });
                break;
            case 'clear':
                this.melody([
                    [N.C5, 0.1], [N.C5, 0.1], [N.C5, 0.1], [N.C5, 0.25],
                    [N.Ab4, 0.25], [N.Bb4, 0.25], [N.C5, 0.12], [0, 0.08], [N.Bb4, 0.1], [N.C5, 0.45]
                ], { volume: 0.11 });
                break;
            case 'star':
                this.tone(1320, now, 0.15, { type: 'triangle', volume: 0.12 });
                this.tone(1760, now + 0.07, 0.2, { type: 'triangle', volume: 0.1 });
                break;
            case 'count':
                this.tone(1400, now, 0.03, { volume: 0.05 });
                break;
            case 'levelup':
                this.melody([
                    [N.G4, 0.09], [N.C5, 0.09], [N.E5, 0.09], [N.G5, 0.09],
                    [N.C6, 0.09], [N.E6, 0.09], [N.G6, 0.45]
                ], { volume: 0.12 });
                this.melody([[0, 0.54], [N.C5, 0.45]], { type: 'triangle', volume: 0.12 });
                break;
            case 'boss':
                this.melody([[N.C3, 0.15], [N.Db3, 0.15], [N.C3, 0.15], [N.G2, 0.4]], { type: 'sawtooth', volume: 0.1 });
                break;
            case 'gameover':
                this.melody([[N.G4, 0.2], [N.Fs4, 0.2], [N.F4, 0.2], [N.E4, 0.6]], { type: 'triangle', volume: 0.14 });
                break;
            case 'fanfare':
                this.melody([
                    [N.C5, 0.12], [N.E5, 0.12], [N.G5, 0.12], [N.C6, 0.3], [N.G5, 0.12], [N.C6, 0.6]
                ], { volume: 0.12 });
                this.melody([
                    [N.C4, 0.36], [N.G4, 0.42], [N.C5, 0.6]
                ], { type: 'triangle', volume: 0.12 });
                break;
        }
    }

    // ---- BGM ----
    startBgm() {
        if (!this.bgmEnabled || this.bgmTimer || !this.ensureContext()) return;
        this.bgmStep = 0;
        this.bgmNextTime = this.ctx.currentTime + 0.05;
        this.bgmTimer = setInterval(() => this.scheduleBgm(), 60);
    }

    stopBgm() {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
    }

    scheduleBgm() {
        const N = SoundEngine.NOTES;
        const stepLen = 0.18;
        // 明るい 4小節ループ（8分音符）
        const lead = [
            N.C5, 0, N.E5, N.G5, N.A5, 0, N.G5, N.E5,
            N.F5, 0, N.A5, N.F5, N.E5, 0, N.D5, 0,
            N.C5, 0, N.E5, N.G5, N.C6, 0, N.B5, N.A5,
            N.G5, N.E5, N.F5, N.D5, N.C5, 0, 0, 0
        ];
        const bass = [N.C3, N.F3, N.A2, N.G2];
        while (this.bgmNextTime < this.ctx.currentTime + 0.3) {
            const i = this.bgmStep % lead.length;
            const t = this.bgmNextTime;
            if (lead[i]) this.tone(lead[i], t, stepLen * 0.8, { type: 'square', volume: 0.035 });
            if (i % 2 === 0) {
                const b = bass[Math.floor(i / 8)];
                this.tone(i % 4 === 0 ? b : b * 2, t, stepLen * 0.9, { type: 'triangle', volume: 0.07 });
            }
            this.bgmNextTime += stepLen;
            this.bgmStep++;
        }
    }

    setSe(on) {
        this.seEnabled = on;
        localStorage.setItem('skm-se', on ? 'on' : 'off');
    }

    setBgm(on) {
        this.bgmEnabled = on;
        localStorage.setItem('skm-bgm', on ? 'on' : 'off');
        if (on) this.startBgm(); else this.stopBgm();
    }
}

SoundEngine.NOTES = {
    G2: 98.0, A2: 110.0, C3: 130.81, Db3: 138.59, F3: 174.61,
    C4: 261.63, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Ab4: 415.3, Bb4: 466.16,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
    C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98
};

const sound = new SoundEngine();
