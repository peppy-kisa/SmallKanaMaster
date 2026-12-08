// ステージ（難易度）ごとの演出データ
const STAGES = {
    1: {
        label: 'STAGE 1',
        name: 'はじまりの もり',
        enemies: [
            ['🐛', 'いもむしん'], ['🐌', 'のろのろん'], ['🐸', 'ケロすけ'],
            ['🦔', 'ちくちくん'], ['🐝', 'ぶんぶん'], ['🐞', 'てんとうん']
        ]
    },
    2: {
        label: 'STAGE 2',
        name: 'ふしぎな どうくつ',
        enemies: [
            ['👻', 'おばけっち'], ['🦇', 'こうもりん'], ['🐙', 'たこたこ'],
            ['🦂', 'さそりん'], ['🕷️', 'くもすけ'], ['🦀', 'カニカニ']
        ]
    },
    3: {
        label: 'STAGE 3',
        name: 'かざんの おしろ',
        enemies: [
            ['🦖', 'ガオザウルス'], ['🐊', 'ワニワニ'], ['🦈', 'サメキング'],
            ['🐍', 'にょろにょろ'], ['👹', 'おにまる'], ['🦂', 'どくさそり']
        ]
    }
};

const BOSS = { emoji: '🐉', name: 'もじドラゴン' };
const MASTER_QUESTION_COUNT = 20;

const PRAISE = ['せいかい！', 'ナイス！', 'すごい！', 'やったね！', 'かんぺき！'];

class KanaGame {
    constructor() {
        this.mode = 'normal';           // 'normal' | 'master'
        this.questions = [];
        this.currentQuestionIndex = 0;
        this.correctAnswers = 0;
        this.gameResults = [];
        this.totalQuestions = 5;
        this.currentLevel = 1;
        this.isAnswering = false;
        this.combo = 0;
        this.maxCombo = 0;
        this.enemyOrder = [];
        this.questionCache = {};
        this.allQuestions = [];
        this.timers = new Set();
        this.lastResult = null;
    }

    // ---------- タイマー管理（途中でやめた時に全部止める） ----------
    later(fn, ms) {
        const id = setTimeout(() => {
            this.timers.delete(id);
            fn();
        }, ms);
        this.timers.add(id);
        return id;
    }

    clearTimers() {
        this.timers.forEach(id => clearTimeout(id));
        this.timers.clear();
    }

    // ---------- データ読み込み ----------
    async fetchLevel(level) {
        if (this.questionCache[level]) return this.questionCache[level];
        const response = await fetch(`data/questions-level${level}.json`);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        const data = await response.json();
        this.questionCache[level] = data.questions;
        return data.questions;
    }

    async loadQuestions(level = 1) {
        try {
            const questions = await this.fetchLevel(level);
            this.questions = this.shuffleArray(questions).slice(0, 5);
            this.currentLevel = level;
            return true;
        } catch (error) {
            console.error('Failed to load questions:', error);
            return false;
        }
    }

    async loadMasterTestQuestions() {
        try {
            const all = [];
            for (let level = 1; level <= 3; level++) {
                all.push(...await this.fetchLevel(level));
            }
            this.allQuestions = all;
            return true;
        } catch (error) {
            console.error('Failed to load master test questions:', error);
            return false;
        }
    }

    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    getLevelForTotal(total) {
        if (total >= 60) return 3;
        if (total >= 20) return 2;
        return 1;
    }

    // ---------- ゲーム開始 ----------
    startGame() {
        this.mode = 'normal';
        this.totalQuestions = this.questions.length;
        this.resetRun();
        this.enemyOrder = this.shuffleArray(STAGES[this.currentLevel].enemies);
        this.setupBattleScreen();
        this.switchScreen('battle-screen');

        const stage = STAGES[this.currentLevel];
        sound.play('start');
        this.showBanner(`<div class="pixel">${stage.label}</div><div>${stage.name}</div><div class="banner-go pixel">START!</div>`, 'stage');
        this.later(() => this.displayQuestion(), 1500);
    }

    startMasterTest() {
        if (this.allQuestions.length === 0) return false;
        this.mode = 'master';
        this.questions = this.shuffleArray(this.allQuestions).slice(0, MASTER_QUESTION_COUNT);
        this.totalQuestions = this.questions.length;
        this.resetRun();
        this.setupBattleScreen();
        this.switchScreen('battle-screen');

        sound.play('boss');
        this.showBanner('<div class="pixel warning">WARNING!</div><div>ボスが あらわれた！</div><div class="banner-small">20もん れんぞく せいかいで たおせ！</div>', 'boss');
        this.later(() => this.displayQuestion(), 2000);
        return true;
    }

    resetRun() {
        this.clearTimers();
        this.currentQuestionIndex = 0;
        this.correctAnswers = 0;
        this.gameResults = [];
        this.isAnswering = false;
        this.combo = 0;
        this.maxCombo = 0;
    }

    setupBattleScreen() {
        const screen = document.getElementById('battle-screen');
        const isMaster = this.mode === 'master';
        screen.classList.toggle('boss-mode', isMaster);
        screen.dataset.level = isMaster ? 'boss' : String(this.currentLevel);

        document.getElementById('stage-label').textContent = isMaster ? 'BOSS BATTLE' : STAGES[this.currentLevel].label;
        document.getElementById('stage-name').textContent = isMaster ? 'マスターテスト' : STAGES[this.currentLevel].name;
        document.getElementById('total-questions').textContent = this.totalQuestions;
        document.getElementById('lives').classList.toggle('hidden', !isMaster);
        document.getElementById('lives').textContent = '❤️';
        this.updateCombo();

        // 進行トラック
        const track = document.getElementById('wave-track');
        track.innerHTML = '';
        track.classList.toggle('compact', isMaster);
        for (let i = 0; i < this.totalQuestions; i++) {
            const pip = document.createElement('span');
            pip.className = 'pip';
            if (!isMaster) pip.textContent = this.enemyOrder[i % this.enemyOrder.length][0];
            track.appendChild(pip);
        }

        // 敵の初期状態
        const enemy = document.getElementById('enemy');
        enemy.className = 'enemy hidden-enemy';
        document.getElementById('enemy-hp').style.width = '100%';
        document.getElementById('question-word').innerHTML = '';
        document.getElementById('options-container').innerHTML = '';
        document.getElementById('hint-display').classList.add('hidden');
        document.getElementById('steal-text').textContent = '';
    }

    // ---------- 出題 ----------
    displayQuestion() {
        if (this.currentQuestionIndex >= this.questions.length) {
            if (this.mode === 'master') this.completeMasterTest();
            else this.endGame();
            return;
        }

        const question = this.questions[this.currentQuestionIndex];
        const isMaster = this.mode === 'master';

        document.getElementById('current-question').textContent = this.currentQuestionIndex + 1;
        document.querySelectorAll('#wave-track .pip').forEach((pip, i) => {
            pip.classList.toggle('current', i === this.currentQuestionIndex);
        });

        // 敵の登場
        const [emoji, name] = isMaster
            ? [BOSS.emoji, BOSS.name]
            : this.enemyOrder[this.currentQuestionIndex % this.enemyOrder.length];
        const enemy = document.getElementById('enemy');
        enemy.textContent = emoji;
        document.getElementById('enemy-name').textContent = name;
        document.getElementById('steal-text').textContent = `${name}が ちいさい もじを とった！`;

        if (isMaster) {
            const hpRatio = (this.totalQuestions - this.correctAnswers) / this.totalQuestions;
            document.getElementById('enemy-hp').style.width = `${hpRatio * 100}%`;
            if (this.currentQuestionIndex === 0) this.restartAnimation(enemy, 'enemy boss enter');
            else enemy.className = 'enemy boss';
        } else {
            document.getElementById('enemy-hp').style.width = '100%';
            this.restartAnimation(enemy, 'enemy enter');
            sound.play('appear');
        }

        // 問題文（◯ を光るスロットにする）
        const wordEl = document.getElementById('question-word');
        wordEl.innerHTML = '';
        question.display.split('').forEach(ch => {
            const span = document.createElement('span');
            if (ch === '◯') {
                span.className = 'slot';
                span.textContent = '？';
            } else {
                span.className = 'kana';
                span.textContent = ch;
            }
            wordEl.appendChild(span);
        });
        this.restartAnimation(wordEl, 'question-word pop-in');

        document.getElementById('hint-display').classList.add('hidden');
        this.displayOptions(question);
        this.isAnswering = true;
    }

    displayOptions(question) {
        const container = document.getElementById('options-container');
        container.innerHTML = '';
        this.shuffleArray(question.options).forEach((option, i) => {
            const button = document.createElement('button');
            button.className = 'option-button';
            button.dataset.answer = option;
            button.style.setProperty('--i', i);
            button.innerHTML = `<span class="key-label pixel">${i + 1}</span><span class="option-char"></span>`;
            button.querySelector('.option-char').textContent = option;
            button.addEventListener('click', () => this.selectAnswer(option));
            container.appendChild(button);
        });
    }

    // ---------- 回答 ----------
    selectAnswer(selectedAnswer) {
        if (!this.isAnswering) return;
        this.isAnswering = false;

        const question = this.questions[this.currentQuestionIndex];
        const correctAnswer = question.correctAnswer;
        const isCorrect = selectedAnswer === correctAnswer;

        document.querySelectorAll('#options-container .option-button').forEach(button => {
            button.classList.add('disabled');
            if (button.dataset.answer === correctAnswer) {
                button.classList.add('correct');
            } else if (button.dataset.answer === selectedAnswer) {
                button.classList.add('incorrect');
            }
        });

        // スロットに正しい文字を入れる
        const slot = document.querySelector('#question-word .slot');
        if (slot) {
            slot.textContent = correctAnswer;
            slot.classList.add(isCorrect ? 'filled' : 'revealed');
        }

        const pip = document.querySelectorAll('#wave-track .pip')[this.currentQuestionIndex];
        if (pip) {
            pip.classList.remove('current');
            pip.classList.add(isCorrect ? 'win' : 'lose');
            if (this.mode === 'normal') pip.textContent = isCorrect ? '⭕' : '✖';
        }

        this.gameResults.push({ question, selectedAnswer, isCorrect });

        if (isCorrect) {
            this.onCorrect(question);
        } else {
            this.onIncorrect(question);
        }
    }

    onCorrect(question) {
        this.correctAnswers++;
        this.combo++;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.updateCombo(true);

        const enemy = document.getElementById('enemy');
        const isMaster = this.mode === 'master';
        const isLast = this.currentQuestionIndex === this.totalQuestions - 1;

        sound.play('correct');
        this.slashEffect();
        this.later(() => sound.play('slash'), 80);

        this.restartAnimation(enemy, isMaster ? 'enemy boss hit' : 'enemy hit');

        if (isMaster) {
            const hpRatio = (this.totalQuestions - this.correctAnswers) / this.totalQuestions;
            document.getElementById('enemy-hp').style.width = `${hpRatio * 100}%`;
            this.damageNumber('-1');
        } else {
            document.getElementById('enemy-hp').style.width = '0%';
            this.later(() => {
                sound.play('defeat');
                enemy.className = 'enemy defeated';
                this.burstAtElement(enemy, { chars: ['⭐', '✨', '💫'], count: 12 });
                this.damageNumber('+1 EXP', 'exp');
            }, 350);
        }

        const praise = this.combo >= 3 ? `${this.combo} れんぞく！` : PRAISE[Math.floor(Math.random() * PRAISE.length)];
        this.popText(praise, 'good');
        if (this.combo >= 2) this.later(() => sound.play('combo'), 250);

        const delay = isMaster && isLast ? 400 : 1700;
        this.later(() => {
            this.currentQuestionIndex++;
            this.displayQuestion();
        }, delay);
    }

    onIncorrect(question) {
        this.combo = 0;
        this.updateCombo();

        const enemy = document.getElementById('enemy');
        const isMaster = this.mode === 'master';

        sound.play('wrong');
        this.restartAnimation(enemy, isMaster ? 'enemy boss attack' : 'enemy attack');
        this.later(() => {
            sound.play('hurt');
            this.shakeScreen();
            this.flash('red');
        }, 250);

        this.popText('おしい！', 'bad', `こたえは「${question.word}」`);

        if (isMaster) {
            document.getElementById('lives').textContent = '💔';
            this.later(() => this.failMasterTest(question), 1800);
            return;
        }

        this.later(() => {
            enemy.className = 'enemy escape';
        }, 1200);
        this.later(() => {
            this.currentQuestionIndex++;
            this.displayQuestion();
        }, 2600);
    }

    updateCombo(bump = false) {
        const combo = document.getElementById('combo');
        if (this.combo >= 2) {
            combo.classList.remove('hidden');
            document.getElementById('combo-count').textContent = this.combo;
            if (bump) this.restartAnimation(combo, 'combo bump');
        } else {
            combo.className = 'combo hidden';
        }
    }

    showHint() {
        if (!this.isAnswering) return;
        const question = this.questions[this.currentQuestionIndex];
        document.getElementById('hint-text').textContent = question.hint;
        const hint = document.getElementById('hint-display');
        hint.classList.remove('hidden');
        this.restartAnimation(hint, 'hint-bubble pop-in');
        sound.play('tap');
    }

    playQuestionAudio() {
        const question = this.questions[this.currentQuestionIndex];
        if (!question || !('speechSynthesis' in window)) return;
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(question.word);
        utterance.lang = 'ja-JP';
        utterance.rate = 0.8;
        speechSynthesis.speak(utterance);
    }

    // ---------- 通常ステージ終了 ----------
    endGame() {
        const before = gameStorage.loadGameData();
        const gameData = gameStorage.updateTotalCorrect(this.correctAnswers);
        this.lastResult = {
            beforeTotal: before.totalCorrect,
            afterTotal: gameData.totalCorrect,
            wasRankUp: gameData.wasRankUp,
            rank: gameData.currentRank,
            badge: gameData.rankBadge,
            characterLevel: gameData.characterLevel
        };
        this.later(() => this.showResultScreen(), 500);
    }

    showResultScreen() {
        const correct = this.correctAnswers;
        const total = this.totalQuestions;
        const result = this.lastResult;
        const starCount = correct === total ? 3 : correct >= 3 ? 2 : correct >= 1 ? 1 : 0;

        const titles = [
            ['NICE TRY!', 'つぎは がんばろう！'],
            ['GOOD!', 'ステージ クリア！'],
            ['GREAT!', 'ステージ クリア！'],
            ['PERFECT!', 'ぜんもん せいかい！']
        ];
        document.getElementById('result-title').textContent = titles[starCount][0];
        document.getElementById('result-sub').textContent = titles[starCount][1];
        document.getElementById('total-count').textContent = total;
        document.getElementById('exp-gained').textContent = `+${correct}`;

        const scoreEl = document.getElementById('correct-count');
        scoreEl.textContent = '0';

        // 星
        const stars = document.querySelectorAll('#stars-row .big-star');
        stars.forEach(star => star.classList.remove('on'));

        // EXPバー
        const fill = document.getElementById('result-exp-fill');
        const rankText = document.getElementById('result-rank');
        const beforeProg = gameStorage.getRankProgress(result.beforeTotal);
        fill.style.transition = 'none';
        fill.style.width = `${beforeProg.ratio * 100}%`;
        rankText.textContent = '';

        // パーフェクト
        const perfect = document.getElementById('perfect-bonus');
        perfect.className = 'perfect-bonus hidden';

        // 結果リスト
        const list = document.getElementById('results-list');
        list.innerHTML = '';
        this.gameResults.forEach((r, i) => {
            const item = document.createElement('div');
            item.className = `result-item ${r.isCorrect ? 'ok' : 'ng'}`;
            item.style.setProperty('--i', i);
            const mark = document.createElement('span');
            mark.className = 'result-mark';
            mark.textContent = r.isCorrect ? '⭕' : '✖';
            const word = document.createElement('span');
            word.className = 'result-word';
            word.textContent = r.question.word;
            item.append(mark, word);
            list.appendChild(item);
        });

        this.switchScreen('result-screen');
        sound.play(starCount >= 1 ? 'clear' : 'gameover');

        // 演出タイムライン
        let t = 600;
        for (let i = 0; i < starCount; i++) {
            this.later(() => {
                stars[i].classList.add('on');
                sound.play('star');
                this.burstAtElement(stars[i], { chars: ['✨', '⭐'], count: 6 });
            }, t + i * 350);
        }
        t += starCount * 350 + 200;

        for (let n = 1; n <= correct; n++) {
            this.later(() => {
                scoreEl.textContent = n;
                this.restartAnimation(scoreEl, 'score-num bump');
                sound.play('count');
            }, t + n * 120);
        }
        t += correct * 120 + 200;

        this.later(() => {
            const after = result.wasRankUp ? { ratio: 1, toNext: 0 } : gameStorage.getRankProgress(result.afterTotal);
            fill.style.transition = '';
            fill.style.width = `${after.ratio * 100}%`;
            const prog = gameStorage.getRankProgress(result.afterTotal);
            rankText.textContent = prog.toNext > 0
                ? `つぎの ランクまで あと ${prog.toNext}`
                : (result.wasRankUp ? 'ランクアップ！' : 'さいこうランク！');
        }, t);
        t += 900;

        if (correct === total) {
            this.later(() => {
                perfect.classList.remove('hidden');
                perfect.classList.add('slam');
                sound.play('levelup');
                this.confetti(30);
            }, t);
            t += 900;
        }

        if (result.wasRankUp) {
            this.later(() => this.showRankUp(result), t + 300);
        }
    }

    showRankUp(result) {
        document.getElementById('new-rank-name').textContent = result.rank;
        document.getElementById('new-rank-badge').textContent = result.badge;
        document.getElementById('rankup-character').textContent = gameStorage.getCharacterEmoji(result.characterLevel);
        const overlay = document.getElementById('rankup-overlay');
        overlay.classList.remove('hidden');
        sound.play('fanfare');
        this.confetti(60);
        document.getElementById('rankup-ok').focus();
    }

    hideRankUp() {
        document.getElementById('rankup-overlay').classList.add('hidden');
    }

    // ---------- マスターテスト ----------
    failMasterTest(question) {
        sound.play('gameover');
        document.getElementById('gameover-progress').textContent = this.correctAnswers;
        document.getElementById('gameover-answer').textContent = `こたえ：${question.word}`;
        document.getElementById('gameover-overlay').classList.remove('hidden');
        document.getElementById('gameover-retry').focus();
    }

    hideGameOver() {
        document.getElementById('gameover-overlay').classList.add('hidden');
    }

    completeMasterTest() {
        const enemy = document.getElementById('enemy');
        const count = gameStorage.incrementMasterTestCount();

        document.getElementById('enemy-hp').style.width = '0%';
        this.isAnswering = false;
        sound.play('defeat');
        enemy.className = 'enemy boss boss-defeated';
        this.flash('white');
        for (let i = 0; i < 6; i++) {
            this.later(() => this.burstAtElement(enemy, { chars: ['💥', '⭐', '✨'], count: 10, spread: 220 }), i * 200);
        }
        this.later(() => this.showBanner('<div class="pixel">VICTORY!</div><div>ボスを たおした！</div>', 'victory'), 900);

        this.later(() => {
            document.getElementById('cert-count').textContent = `👑 × ${count}`;
            this.switchScreen('master-complete-screen');
            sound.play('fanfare');
            this.createCrownRain();
            this.confetti(80);
        }, 2600);
    }

    createCrownRain() {
        const rain = document.querySelector('.crown-rain');
        rain.innerHTML = '';
        for (let i = 0; i < 24; i++) {
            const crown = document.createElement('span');
            crown.textContent = '👑';
            crown.style.left = `${Math.random() * 100}%`;
            crown.style.animationDelay = `${Math.random() * 5}s`;
            crown.style.animationDuration = `${4 + Math.random() * 3}s`;
            crown.style.fontSize = `${1 + Math.random() * 1.5}rem`;
            rain.appendChild(crown);
        }
    }

    // ---------- 演出ヘルパー ----------
    restartAnimation(el, className) {
        el.className = '';
        void el.offsetWidth;
        el.className = className;
    }

    showBanner(html, type = '') {
        const banner = document.getElementById('banner');
        banner.innerHTML = html;
        banner.className = `banner ${type}`;
        void banner.offsetWidth;
        banner.classList.add('show');
        this.later(() => banner.classList.add('hidden'), type === 'boss' ? 1900 : 1400);
    }

    popText(text, type, sub = '') {
        const el = document.createElement('div');
        el.className = `pop-text ${type}`;
        el.textContent = text;
        if (sub) {
            const s = document.createElement('div');
            s.className = 'pop-sub';
            s.textContent = sub;
            el.appendChild(s);
        }
        document.getElementById('fx-layer').appendChild(el);
        setTimeout(() => el.remove(), 1800);
    }

    damageNumber(text, type = '') {
        const fx = document.getElementById('arena-fx');
        const el = document.createElement('div');
        el.className = `damage ${type}`;
        el.textContent = text;
        fx.appendChild(el);
        setTimeout(() => el.remove(), 1200);
    }

    slashEffect() {
        const fx = document.getElementById('arena-fx');
        for (let i = 0; i < 2; i++) {
            const slash = document.createElement('div');
            slash.className = 'slash';
            slash.style.setProperty('--r', i === 0 ? '-35deg' : '35deg');
            slash.style.animationDelay = `${i * 90}ms`;
            fx.appendChild(slash);
            setTimeout(() => slash.remove(), 600);
        }
    }

    burstAtElement(el, { chars = ['✨'], count = 10, spread = 140 } = {}) {
        const rect = el.getBoundingClientRect();
        this.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, { chars, count, spread });
    }

    burst(x, y, { chars = ['✨'], count = 10, spread = 140 } = {}) {
        const layer = document.getElementById('fx-layer');
        for (let i = 0; i < count; i++) {
            const p = document.createElement('span');
            p.className = 'particle';
            p.textContent = chars[i % chars.length];
            const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
            const dist = spread * (0.5 + Math.random() * 0.5);
            p.style.left = `${x}px`;
            p.style.top = `${y}px`;
            p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
            p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
            p.style.fontSize = `${1 + Math.random() * 1.2}rem`;
            layer.appendChild(p);
            setTimeout(() => p.remove(), 1000);
        }
    }

    confetti(count = 40) {
        const colors = ['#FFD23F', '#FF5DA2', '#3EC1F3', '#4ADE80', '#A78BFA', '#FF8A3D'];
        const layer = document.getElementById('fx-layer');
        for (let i = 0; i < count; i++) {
            const c = document.createElement('span');
            c.className = 'confetti';
            c.style.left = `${Math.random() * 100}vw`;
            c.style.background = colors[i % colors.length];
            c.style.animationDelay = `${Math.random() * 0.8}s`;
            c.style.animationDuration = `${2 + Math.random() * 1.5}s`;
            c.style.setProperty('--drift', `${(Math.random() - 0.5) * 200}px`);
            c.style.setProperty('--spin', `${360 + Math.random() * 720}deg`);
            layer.appendChild(c);
            setTimeout(() => c.remove(), 4500);
        }
    }

    shakeScreen() {
        const app = document.getElementById('app');
        this.restartAnimation(app, 'shake');
    }

    flash(color) {
        const flash = document.getElementById('flash');
        this.restartAnimation(flash, `flash ${color}`);
    }

    // ---------- 画面遷移 ----------
    switchScreen(screenId) {
        document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));
        const target = document.getElementById(screenId);
        if (target) target.classList.add('active');
        window.scrollTo(0, 0);
    }

    returnToTop() {
        this.clearTimers();
        this.isAnswering = false;
        if ('speechSynthesis' in window) speechSynthesis.cancel();
        this.hideRankUp();
        this.hideGameOver();
        document.getElementById('banner').className = 'banner hidden';
        this.switchScreen('top-screen');
        this.updateTopScreen();
    }

    retry() {
        this.hideRankUp();
        return startNewGame();
    }

    // ---------- タイトル画面 ----------
    updateTopScreen() {
        const gameData = gameStorage.loadGameData();

        document.getElementById('current-rank').textContent = gameData.currentRank;
        document.getElementById('rank-badge').textContent = gameData.rankBadge;

        const prog = gameStorage.getRankProgress(gameData.totalCorrect);
        document.getElementById('exp-fill').style.width = `${prog.ratio * 100}%`;
        document.getElementById('progress-to-next').textContent = prog.toNext > 0
            ? `つぎの ランクまで あと ${prog.toNext}`
            : 'さいこうランク！';

        document.getElementById('total-correct').textContent = gameData.totalCorrect;
        document.getElementById('stamp-count').textContent = (gameData.stamps || []).length;

        const character = document.getElementById('character');
        character.textContent = gameStorage.getCharacterEmoji(gameData.characterLevel);
        character.className = `character level-${gameData.characterLevel}`;

        const level = this.getLevelForTotal(gameData.totalCorrect);
        document.getElementById('stage-preview').textContent = `ステージ ${level}・${STAGES[level].name}`;

        this.updateCrownDisplay(gameData.masterTestCount || 0);
    }

    updateCrownDisplay(count) {
        const display = document.getElementById('crown-display');
        display.innerHTML = '';
        display.classList.toggle('empty', count === 0);
        for (let i = 0; i < count; i++) {
            const crown = document.createElement('span');
            crown.className = 'crown-item';
            crown.textContent = '👑';
            crown.style.setProperty('--delay', `${i * 0.15}s`);
            display.appendChild(crown);
        }
    }
}

const kanaGame = new KanaGame();
