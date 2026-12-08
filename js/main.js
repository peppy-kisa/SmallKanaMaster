document.addEventListener('DOMContentLoaded', () => {
    decorateLogo();
    initializeApp();
    attachEventListeners();
    updateSoundButtons();
});

function initializeApp() {
    kanaGame.updateTopScreen();

    Promise.all([
        kanaGame.loadQuestions(1),
        kanaGame.loadMasterTestQuestions()
    ]).then(([questionsLoaded, masterTestLoaded]) => {
        if (!questionsLoaded) {
            showToast('もんだいの よみこみに しっぱいしました。');
        } else if (!masterTestLoaded) {
            showToast('マスターテストの よみこみに しっぱいしました。');
        }
    }).catch(error => {
        console.error('Initialization error:', error);
        showToast('アプリの じゅんびに しっぱいしました。');
    });
}

// ロゴの文字を 1文字ずつ ぴょこぴょこ させる
function decorateLogo() {
    ['logo-line1', 'logo-line2'].forEach((id, line) => {
        const el = document.getElementById(id);
        const text = el.textContent;
        el.textContent = '';
        [...text].forEach((ch, i) => {
            const span = document.createElement('span');
            span.className = 'logo-char';
            span.textContent = ch;
            span.style.setProperty('--d', `${(i + line * 3) * 0.08}s`);
            el.appendChild(span);
        });
    });
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

// ---------- ゲーム内ダイアログ（confirm の代わり） ----------
let modalResolver = null;

function showModal({ icon = '❓', title = '', body = '', okText = 'はい', cancelText = 'やめる', danger = false }) {
    document.getElementById('modal-icon').textContent = icon;
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').textContent = body;
    const ok = document.getElementById('modal-ok');
    ok.textContent = okText;
    ok.className = `game-button ${danger ? 'red' : 'yellow'}`;
    document.getElementById('modal-cancel').textContent = cancelText;
    document.getElementById('modal').classList.remove('hidden');
    sound.play('tap');
    document.getElementById('modal-cancel').focus();
    return new Promise(resolve => {
        modalResolver = resolve;
    });
}

function closeModal(result) {
    document.getElementById('modal').classList.add('hidden');
    if (modalResolver) {
        const resolve = modalResolver;
        modalResolver = null;
        resolve(result);
    }
}

function isOpen(id) {
    return !document.getElementById(id).classList.contains('hidden');
}

// ---------- イベント ----------
function attachEventListeners() {
    const on = (id, handler) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', handler);
    };

    on('start-button', startNewGame);
    on('master-test-button', startMasterTest);
    on('reset-button', resetGameData);
    on('hint-button', () => kanaGame.showHint());
    on('audio-button', () => kanaGame.playQuestionAudio());
    on('retry-button', () => { sound.play('tap'); kanaGame.retry(); });
    on('home-button', () => { sound.play('tap'); kanaGame.returnToTop(); });
    on('rankup-ok', () => { sound.play('tap'); kanaGame.hideRankUp(); });
    on('master-complete-ok', () => { sound.play('tap'); kanaGame.returnToTop(); });
    on('gameover-retry', () => { kanaGame.hideGameOver(); kanaGame.startMasterTest(); });
    on('gameover-home', () => { sound.play('tap'); kanaGame.returnToTop(); });
    on('quit-button', quitBattle);
    on('character', playCharacterAnimation);
    on('modal-ok', () => closeModal(true));
    on('modal-cancel', () => closeModal(false));

    on('se-toggle', () => {
        sound.setSe(!sound.seEnabled);
        sound.play('tap');
        updateSoundButtons();
    });
    on('bgm-toggle', () => {
        sound.setBgm(!sound.bgmEnabled);
        updateSoundButtons();
    });

    // ブラウザは ユーザー操作の あとでないと 音を出せないので、最初のタップで BGM を開始
    document.addEventListener('pointerdown', () => sound.startBgm(), { once: true });
    document.addEventListener('keydown', handleKeyboardInput);
}

function updateSoundButtons() {
    const se = document.getElementById('se-toggle');
    se.textContent = sound.seEnabled ? '🔊' : '🔇';
    se.classList.toggle('off', !sound.seEnabled);
    se.setAttribute('aria-pressed', String(sound.seEnabled));
    const bgm = document.getElementById('bgm-toggle');
    bgm.classList.toggle('off', !sound.bgmEnabled);
    bgm.setAttribute('aria-pressed', String(sound.bgmEnabled));
}

let starting = false;

async function startNewGame() {
    if (starting) return;
    starting = true;
    sound.play('tap');
    const gameData = gameStorage.loadGameData();
    const level = kanaGame.getLevelForTotal(gameData.totalCorrect);

    const success = await kanaGame.loadQuestions(level);
    starting = false;
    if (success) {
        kanaGame.startGame();
    } else {
        showToast('ゲームを はじめられませんでした。');
    }
}

async function startMasterTest() {
    sound.play('tap');
    if (kanaGame.allQuestions.length === 0) {
        showToast('マスターテストの じゅんびが できていません。');
        return;
    }
    const ok = await showModal({
        icon: '🐉',
        title: 'ボスに ちょうせん する？',
        body: '20もん れんぞくで せいかい すると マスターに なれるよ。1かい まちがえたら さいしょから やりなおし！',
        okText: 'ちょうせん！',
        cancelText: 'やめる'
    });
    if (ok) kanaGame.startMasterTest();
}

async function quitBattle() {
    const ok = await showModal({
        icon: '🏳️',
        title: 'ぼうけんを やめる？',
        body: 'タイトルに もどります。いまの ステージの きろくは のこりません。',
        okText: 'やめる',
        cancelText: 'つづける'
    });
    if (ok) kanaGame.returnToTop();
}

async function resetGameData() {
    const first = await showModal({
        icon: '🗑️',
        title: 'きろくを けしますか？',
        body: 'せいかいすう・ランク・おうかん・スタンプが ぜんぶ きえます。もとに もどせません。',
        okText: 'けす',
        cancelText: 'やめる',
        danger: true
    });
    if (!first) return;

    const second = await showModal({
        icon: '⚠️',
        title: 'ほんとうに けしますか？',
        body: 'もう いちど かくにん します。',
        okText: 'ほんとうに けす',
        cancelText: 'やめる',
        danger: true
    });
    if (!second) return;

    if (gameStorage.resetData()) {
        kanaGame.updateTopScreen();
        kanaGame.popText('きろくを けしました', 'good', 'あたらしく はじめよう！');
    } else {
        showToast('きろくの さくじょに しっぱい しました。');
    }
}

const CHARACTER_LINES = [
    'がんばろう！', 'いっしょに ぼうけん しよう！', 'ちいさい「っ」を さがそう！',
    'ゃ・ゅ・ょ は ともだち！', 'きょうも がんばってるね！', 'つんつん しないで〜'
];

function playCharacterAnimation() {
    const character = document.getElementById('character');
    const speech = document.getElementById('character-speech');
    const level = character.className.match(/level-\d/)?.[0] || 'level-1';
    kanaGame.restartAnimation(character, `character ${level} jump`);
    speech.textContent = CHARACTER_LINES[Math.floor(Math.random() * CHARACTER_LINES.length)];
    kanaGame.restartAnimation(speech, 'speech show');
    sound.play('appear');
}

// ---------- キーボード ----------
function handleKeyboardInput(event) {
    if (event.repeat) return;
    const key = event.key;

    if (isOpen('modal')) {
        if (key === 'Escape') closeModal(false);
        return; // Enter はフォーカス中のボタンに任せる
    }
    if (isOpen('rankup-overlay')) {
        if (key === 'Enter' || key === ' ') {
            event.preventDefault();
            kanaGame.hideRankUp();
        }
        return;
    }
    if (isOpen('gameover-overlay')) return;

    const current = document.querySelector('.screen.active');
    if (!current) return;
    // ボタンに フォーカスが ある時の Enter/スペースは ブラウザの 標準動作に まかせる
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';

    switch (current.id) {
        case 'top-screen':
            if ((key === 'Enter' || key === ' ') && !onButton) {
                event.preventDefault();
                startNewGame();
            }
            break;

        case 'battle-screen':
            if (key === 'h' || key === 'H') {
                kanaGame.showHint();
            } else if (key === 's' || key === 'S') {
                kanaGame.playQuestionAudio();
            } else if (key === 'Escape') {
                quitBattle();
            } else if (['1', '2', '3', '4'].includes(key)) {
                const buttons = document.querySelectorAll('#options-container .option-button');
                const button = buttons[parseInt(key, 10) - 1];
                if (button && !button.classList.contains('disabled')) button.click();
            }
            break;

        case 'result-screen':
            if (key === 'r' || key === 'R') {
                kanaGame.retry();
            } else if (key === 'h' || key === 'H') {
                kanaGame.returnToTop();
            }
            break;
    }
}

window.addEventListener('beforeunload', () => {
    gameStorage.saveGameData({ lastPlayDate: new Date().toISOString().split('T')[0] });
});
