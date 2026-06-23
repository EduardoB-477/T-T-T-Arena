// --- 1. CONFIGURAÇÃO E ESTADO GLOBAL ---
let state = {
    playerName: "Jogador 1",
    playerAvatar: "fa-user-ninja",
    points: 0,
    xp: 0,
    level: 1,
    wins: 0, losses: 0, draws: 0,
    totalGames: 0,
    winsAgainstAi: { facil: false, medio: false, imbativel: false },
    unlockedThemes: ["classico"],
    unlockedAchievements: [],
    currentTheme: "classico",
    baseMode: "dark", 
    blitzEnabled: false,
    soundVolume: 0.5,
    lastLoginDate: "",
    history: [],
    
    // Controle do Objeto Misterioso / Mercado
    secretInteracted: false,      
    secretDecrypted: false,       
    puzzleFrequency: 100.0,       
    
    // Modificadores de Loja
    modifiers: {
        doubleOrNothing: false,
        undoMoveAvailable: false,
        breakAiPurchased: false   
    },
    undoUsedThisMatch: false,
    previousBoardState: null
};

const winningConditions = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
let board = ["","","","","","","","",""]; 
let currentPlayer = "X";
let isGameActive = true;
let isAiMode = false;
let blitzTimer = null;
let blitzTimeLeft = 5;
let playerSymbol = "X"; 

let isBlockSelectionPhase = false;
let blockedCells = []; 

// --- 2. LISTA DE CONQUISTAS ---
const achievementsData = [
    { id: 1, title: "Primeiros Passos", desc: "Jogue a primeira partida", reward: "0 pts", check: () => state.totalGames >= 1 },
    { id: 2, title: "Equilíbrio", desc: "Primeiro empate registrado", reward: "0 pts", check: () => state.draws >= 1 },
    { id: 3, title: "Cair para Levantar", desc: "Sua primeira derrota", reward: "0 pts", check: () => state.losses >= 1 },
    { id: 4, title: "Veterano Casual", desc: "Jogue 10 partidas", reward: "15 pontos", check: () => state.totalGames >= 10, runBonus: () => state.points += 15 },
    { id: 5, title: "Incansável", desc: "Jogue 50 partidas", reward: "50 pts + Tema Neon", check: () => state.totalGames >= 50, runBonus: () => { state.points += 50; unlockTheme("neon"); } },
    { id: 6, title: "Competidor Estelar", desc: "Vença 10 partidas", reward: "100 pts + Tema Starfire", check: () => state.wins >= 10, runBonus: () => { state.points += 100; unlockTheme("starfire"); } },
    { id: 7, title: "Mestre Supremo", desc: "Vença 50 partidas", reward: "500 pts + Tema Golden", check: () => state.wins >= 50, runBonus: () => { state.points += 500; unlockTheme("golden"); } },
    { id: 8, title: "Hackeando a IA", desc: "Vença os 3 níveis de IA", reward: "500 pts + Tema Matrix", check: () => state.winsAgainstAi.facil && state.winsAgainstAi.medio && state.winsAgainstAi.imbativel, runBonus: () => { state.points += 500; unlockTheme("matrix"); } },
    { id: 9, title: "Quebrando o Sistema", desc: "Vença a IA Imbatível", reward: "1000 pts + Tema Matrix Suprema", check: () => state.winsAgainstAi.imbativel, runBonus: () => { state.points += 1000; unlockTheme("matrixsuprema"); } },
    { id: 10, title: "Descriptógrafo Real", desc: "Sintonize o Objeto Misterioso e acesse o Mercado Negro", reward: "Tema Secreto ???", check: () => state.secretDecrypted, runBonus: () => { unlockTheme("???"); } }
];

// --- 3. AUDIO SYNTH ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
    if (state.soundVolume === 0) return;
    try {
        const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        gain.gain.setValueAtTime(state.soundVolume * 0.3, audioCtx.currentTime);
        if (type === 'click') {
            osc.frequency.setValueAtTime(450, audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08); osc.start(); osc.stop(audioCtx.currentTime + 0.08);
        } else if (type === 'win' || type === 'draw') {
            osc.frequency.setValueAtTime(type === 'win' ? 350 : 220, audioCtx.currentTime); osc.frequency.exponentialRampToValueAtTime(type === 'win' ? 700 : 150, audioCtx.currentTime + 0.4); gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.45); osc.start(); osc.stop(audioCtx.currentTime + 0.45);
        } else if (type === 'tick') {
            osc.frequency.setValueAtTime(800, audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.04); osc.start(); osc.stop(audioCtx.currentTime + 0.04);
        }
    } catch (e) {}
}

// --- 4. ENGINE E INICIALIZAÇÃO ---
document.addEventListener("DOMContentLoaded", () => {
    loadState();
    checkDailyLogin();
    initTabs();
    initGameEvents();
    initSettingsEvents();
    initPuzzleEvents();
    initShopEvents();
    renderAchievements();
    updateUiElements();
    checkAchievements();
});

function saveState() { localStorage.setItem("ttt_arena_save", JSON.stringify(state)); }
function loadState() {
    let saved = localStorage.getItem("ttt_arena_save");
    if (saved) state = { ...state, ...JSON.parse(saved) };
}
function checkDailyLogin() {
    let today = new Date().toDateString();
    if (state.lastLoginDate !== today) { state.points += 10; state.lastLoginDate = today; saveState(); }
}

// --- 5. NAVEGAÇÃO INTERNA ---
function initTabs() {
    const items = document.querySelectorAll(".nav-item");
    items.forEach(item => {
        item.addEventListener("click", (e) => {
            e.preventDefault();
            items.forEach(i => i.classList.remove("active"));
            document.querySelectorAll(".tab-content").forEach(tab => tab.classList.remove("active"));
            item.classList.add("active");
            const targetTab = item.getAttribute("data-tab");
            document.getElementById(targetTab).classList.add("active");
            document.getElementById("nav-links").classList.remove("open");
        });
    });
    document.getElementById("menu-toggle").addEventListener("click", () => { document.getElementById("nav-links").classList.toggle("open"); });
}

// --- 6. LOGICA DO TABULEIRO ---
function initGameEvents() {
    document.querySelectorAll(".cell").forEach(c => c.addEventListener("click", handleCellClick));
    document.getElementById("btn-pvp").addEventListener("click", () => toggleGameMode(false));
    document.getElementById("btn-pve").addEventListener("click", () => toggleGameMode(true));
    document.getElementById("reset-btn").addEventListener("click", resetGameBoard);
    document.getElementById("share-btn").addEventListener("click", shareApp);
    
    document.getElementById("player-name").addEventListener("change", (e) => { state.playerName = e.target.value || "Jogador 1"; saveState(); updateUiElements(); });
    document.getElementById("profile-avatar-select").addEventListener("change", (e) => { state.playerAvatar = e.target.value; saveState(); updateUiElements(); });
    document.getElementById("player-symbol-select").addEventListener("change", (e) => { playerSymbol = e.target.value; resetGameBoard(); });

    document.getElementById("btn-lock-blocks").addEventListener("click", confirmSystemHackBlocks);
}

function toggleGameMode(ai) {
    isAiMode = ai;
    document.getElementById("btn-pve").classList.toggle("active", ai);
    document.getElementById("btn-pvp").classList.toggle("active", !ai);
    document.getElementById("difficulty-box").style.display = ai ? "block" : "none";
    document.getElementById("symbol-box").style.display = ai ? "block" : "none";
    
    resetGameBoard();
}

function handleCellClick(e) {
    const idx = parseInt(e.target.getAttribute("data-index"));

    if (isBlockSelectionPhase) {
        if (blockedCells.includes(idx)) {
            blockedCells = blockedCells.filter(i => i !== idx);
            e.target.classList.remove("blocked-node");
            e.target.innerText = "";
        } else {
            if (blockedCells.length >= 2) return;
            blockedCells.push(idx);
            e.target.classList.add("blocked-node");
            e.target.innerText = "🔒";
            playSound('tick');
        }
        return;
    }

    if ((board[idx] !== "" && board[idx] !== "BLOCK") || !isGameActive) return;
    if (isAiMode && currentPlayer !== playerSymbol) return;

    if (board[idx] === "BLOCK") {
        e.target.classList.remove("blocked-node");
    }

    state.previousBoardState = [...board];
    state.undoUsedThisMatch = false;

    stopBlitzTimer();
    executeMove(idx, currentPlayer);

    if (isGameActive) {
        if (isAiMode) {
            document.getElementById("status-text").innerText = "IA processando...";
            setTimeout(executeAiMove, 400);
        } else {
            startBlitzTimer();
        }
    }
}

function executeMove(idx, player) {
    board[idx] = player;
    const cell = document.querySelector(`.cell[data-index='${idx}']`);
    if (cell) { 
        cell.innerText = player; 
        cell.classList.remove("X", "O"); 
        cell.classList.add(player); 
    }
    playSound('click');
    
    if (checkMatchEnd()) return;
    currentPlayer = currentPlayer === "X" ? "O" : "X";
    document.getElementById("status-text").innerText = `Vez de ${currentPlayer}`;
}

// --- 7. INTELIGÊNCIA ARTIFICIAL + MECÂNICA DE TRAPAÇA ---
function executeAiMove() {
    const diff = document.getElementById("ai-difficulty").value;
    let targetIdx;
    let aiSymbol = playerSymbol === "X" ? "O" : "X";

    let availableMoves = [];
    for(let i=0; i<9; i++) {
        if(board[i] === "") {
            availableMoves.push(i);
        }
    }

    if(availableMoves.length === 0) return; 

    if (diff === "facil") {
        targetIdx = availableMoves[Math.floor(Math.random() * availableMoves.length)];
    } else {
        let bestScore = -Infinity;
        for(let i of availableMoves) {
            board[i] = aiSymbol;
            let score = minimaxEngine(board, 0, false, aiSymbol);
            board[i] = "";
            if(score > bestScore) { bestScore = score; targetIdx = i; }
        }
    }

    if (targetIdx !== undefined && targetIdx !== null) {
        executeMove(targetIdx, aiSymbol);
        if (state.modifiers.undoMoveAvailable && !state.undoUsedThisMatch && isGameActive) { injectUndoButton(); }
        if (isGameActive) startBlitzTimer();
    }
}

function minimaxEngine(tempBoard, depth, isMax, aiSymbol) {
    let humanSymbol = aiSymbol === "O" ? "X" : "O";
    let res = evaluateBoard();
    if (res === aiSymbol) return 10 - depth;
    if (res === humanSymbol) return depth - 10;
    
    let frees = [];
    for(let i=0; i<9; i++) { if(tempBoard[i] === "") frees.push(i); }
    if (frees.length === 0) return 0;

    if (isMax) {
        let best = -Infinity;
        for(let i of frees) { tempBoard[i] = aiSymbol; best = Math.max(best, minimaxEngine(tempBoard, depth+1, false, aiSymbol)); tempBoard[i] = ""; }
        return best;
    } else {
        let best = Infinity;
        for(let i of frees) { tempBoard[i] = humanSymbol; best = Math.min(best, minimaxEngine(tempBoard, depth+1, true, aiSymbol)); tempBoard[i] = ""; }
        return best;
    }
}

function evaluateBoard() {
    for (let cond of winningConditions) {
        const [a, b, c] = cond;
        if (board[a] && board[a] !== "BLOCK" && board[a] === board[b] && board[a] === board[c]) return board[a];
    }
    return null;
}

function injectUndoButton() {
    if (document.getElementById("btn-undo-action")) return;
    const actionsArea = document.querySelector(".arena-actions");
    const undoBtn = document.createElement("button");
    undoBtn.id = "btn-undo-action"; undoBtn.className = "btn btn-secondary";
    undoBtn.innerHTML = `<i class="fas fa-undo"></i> Voltar Lance`; undoBtn.style.borderColor = "#ffcc00";
    undoBtn.addEventListener("click", () => {
        board = [...state.previousBoardState]; state.undoUsedThisMatch = true; currentPlayer = playerSymbol;
        document.querySelectorAll(".cell").forEach((c, idx) => {
            if(board[idx] === "BLOCK") {
                c.innerText = "🔒"; c.className = "cell blocked-node";
                return;
            }
            c.innerText = board[idx]; c.className = `cell ${board[idx]}`;
        });
        document.getElementById("status-text").innerText = `Sua vez, ${playerSymbol}!`;
        undoBtn.remove(); playSound('click');
    });
    actionsArea.appendChild(undoBtn);
}

// --- 8. PROCESSAMENTO DA PONTUAÇÃO ---
function checkMatchEnd() {
    let winner = evaluateBoard();
    if (document.getElementById("btn-undo-action")) document.getElementById("btn-undo-action").remove();

    if (winner) {
        stopBlitzTimer(); isGameActive = false;
        let isPlayerWinner = (winner === playerSymbol);
        document.getElementById("status-text").innerText = isAiMode ? (isPlayerWinner ? "Você Venceu!" : "A IA Venceu!") : `Vitória de ${winner}!`;
        
        for (let cond of winningConditions) {
            const [a, b, c] = cond;
            if (board[a] === winner && board[b] === winner && board[c] === winner) {
                document.querySelector(`.cell[data-index='${a}']`).classList.add("winning-cell");
                document.querySelector(`.cell[data-index='${b}']`).classList.add("winning-cell");
                document.querySelector(`.cell[data-index='${c}']`).classList.add("winning-cell");
            }
        }

        playSound('win');
        triggerConfettiCascade();
        processEndData(isPlayerWinner ? "player" : "opponent");
        return true;
    }

    if (board.filter(c => c === "").length === 0) {
        stopBlitzTimer(); isGameActive = false;
        document.getElementById("status-text").innerText = "Empate Perfeito!";
        playSound('draw');
        processEndData("draw");
        return true;
    }
    return false;
}

// --- 9. MECÂNICA BLITZ ---
function startBlitzTimer() {
    if (!state.blitzEnabled) return; stopBlitzTimer(); blitzTimeLeft = 5;
    if (document.getElementById("blitz-timer-container")) document.getElementById("blitz-timer-container").style.display = "block";
    blitzTimer = setInterval(() => {
        blitzTimeLeft--; document.getElementById("blitz-seconds").innerText = blitzTimeLeft; playSound('tick');
        if (blitzTimeLeft <= 0) { stopBlitzTimer(); isGameActive = false; document.getElementById("status-text").innerText = "Tempo Esgotado!"; processEndData("opponent"); }
    }, 1000);
}
function stopBlitzTimer() { clearInterval(blitzTimer); if(document.getElementById("blitz-timer-container")) document.getElementById("blitz-timer-container").style.display = "none"; }

// CORREÇÃO AQUI: O fluxo de início foi totalmente reestruturado para respeitar o símbolo escolhido
function resetGameBoard() {
    stopBlitzTimer();
    board = ["","","","","","","","",""];
    if (document.getElementById("btn-undo-action")) document.getElementById("btn-undo-action").remove();
    
    blockedCells = [];
    document.querySelectorAll(".cell").forEach(c => { c.innerText = ""; c.className = "cell"; });

    if (isAiMode && state.modifiers.breakAiPurchased) {
        isBlockSelectionPhase = true;
        isGameActive = false;
        document.getElementById("hack-ia-panel").style.display = "block";
        document.getElementById("status-text").innerText = "Selecione os bloqueios do sistema...";
        return;
    }

    document.getElementById("hack-ia-panel").style.display = "none";
    isBlockSelectionPhase = false;
    isGameActive = true;
    
    // Configura o jogador inicial padrão do motor (Sempre começa com X)
    currentPlayer = "X"; 

    if (isAiMode && playerSymbol === "O") {
        // Se você escolheu ser "O", a IA assume o "X" e faz a primeira jogada obrigatória da rodada
        document.getElementById("status-text").innerText = "IA processando primeiro lance...";
        isGameActive = false; // Trava cliques rápidos do usuário durante o delay
        setTimeout(() => {
            isGameActive = true;
            let aiMoves = [0, 2, 4, 6, 8]; // Cantos ou centro preferenciais de abertura
            let chosenMove = aiMoves[Math.floor(Math.random() * aiMoves.length)];
            executeMove(chosenMove, "X"); // IA joga como X
            if (isGameActive) {
                document.getElementById("status-text").innerText = "Sua vez, O!";
                startBlitzTimer();
            }
        }, 600);
    } else {
        document.getElementById("status-text").innerText = isAiMode ? `Sua vez, ${playerSymbol}!` : "Vez de X";
        startBlitzTimer();
    }
}

function confirmSystemHackBlocks() {
    isBlockSelectionPhase = false;
    isGameActive = true;
    document.getElementById("hack-ia-panel").style.display = "none";
    
    blockedCells.forEach(idx => {
        board[idx] = "BLOCK";
    });

    currentPlayer = "X";

    if (playerSymbol === "O") {
        document.getElementById("status-text").innerText = "IA processando primeiro lance...";
        isGameActive = false;
        setTimeout(() => {
            isGameActive = true;
            let available = [];
            for(let i=0; i<9; i++) { if(board[i] === "") available.push(i); }
            let chosenMove = available[Math.floor(Math.random() * available.length)];
            executeMove(chosenMove, "X");
            if (isGameActive) {
                document.getElementById("status-text").innerText = "Sua vez, O!";
                startBlitzTimer();
            }
        }, 600);
    } else {
        document.getElementById("status-text").innerText = `Bloqueios aplicados! Sua vez, ${playerSymbol}.`;
        startBlitzTimer();
    }
}

function processEndData(result) {
    state.totalGames++; let logMsg = ""; let xpGanhada = 5;
    if (result === "draw") { state.draws++; logMsg = "Partida empatada."; }
    else if (result === "player") {
        state.wins++; let gain = 10;
        if (isAiMode && state.modifiers.doubleOrNothing) { gain = 20; state.modifiers.doubleOrNothing = false; logMsg = "[Dobro ou Nada] "; }
        state.points += gain; xpGanhada = 25; logMsg += `Você venceu! (+${gain} pts)`;
        if (isAiMode) state.winsAgainstAi[document.getElementById("ai-difficulty").value] = true;
    } else { 
        state.losses++; 
        if (isAiMode && state.modifiers.doubleOrNothing) { state.points = Math.max(0, state.points - 10); state.modifiers.doubleOrNothing = false; logMsg = "[Aposta Perdida] "; }
        logMsg += "Derrota na arena."; 
    }
    state.xp += xpGanhada; let xpNecessaria = state.level * 100;
    if (state.xp >= xpNecessaria) { state.xp -= xpNecessaria; state.level++; }
    state.history.unshift(`${new Date().toLocaleTimeString()}: ${logMsg}`);
    saveState(); updateUiElements(); checkAchievements();
}

// --- 10. ABA ??? TERMINAL DE CRIPTOGRAFIA ---
function initPuzzleEvents() {
    document.getElementById("btn-tune-freq").addEventListener("click", () => {
        let step = (Math.random() * 15 + 5);
        state.puzzleFrequency += step;
        if (state.puzzleFrequency >= 430 && state.puzzleFrequency <= 440) {
            state.puzzleFrequency = 433.5;
            state.secretDecrypted = true;
            playSound('win');
            alert("🔓 SINAL DESCRIPTOGRAFADO! Frequência de rede paralela aberta. Bem-vindo ao Mercado Negro.");
        } else if (state.puzzleFrequency > 440) {
            state.puzzleFrequency = 80 + (Math.random() * 20);
        }
        playSound('click');
        saveState(); updateUiElements(); checkAchievements();
    });
}

// --- 11. MERCADO NEGRO COMPRAS ---
function initShopEvents() {
    const buyButtons = document.querySelectorAll(".btn-buy");
    buyButtons.forEach(btn => {
        btn.addEventListener("click", (e) => {
            const cost = parseInt(btn.getAttribute("data-cost"));
            const parentId = btn.parentElement.id;

            if (state.points < cost) { alert("Pontos Globais insuficientes."); return; }

            if (parentId === "shop-modifier-double") {
                if(state.modifiers.doubleOrNothing) return; state.modifiers.doubleOrNothing = true;
            } else if (parentId === "shop-modifier-undo") {
                if(state.modifiers.undoMoveAvailable) return; state.modifiers.undoMoveAvailable = true;
            } else if (parentId === "shop-modifier-break-ai") {
                if(state.modifiers.breakAiPurchased) return; state.modifiers.breakAiPurchased = true;
            }

            state.points -= cost; playSound('win'); saveState(); updateUiElements();
            alert("Modificador acoplado ao sistema com sucesso!");
        });
    });
}

// --- 12. SISTEMA DE RECOMPENSAS ---
function renderAchievements() {
    const container = document.getElementById("achievements-container"); if (!container) return; container.innerHTML = "";
    achievementsData.forEach(ach => {
        let isUnlocked = state.unlockedAchievements.includes(ach.id);
        let card = document.createElement("div"); card.className = `achievement-card ${isUnlocked ? 'unlocked' : ''}`;
        card.innerHTML = `<div class="ach-icon"><i class="fas ${isUnlocked ? 'fa-lock-open' : 'fa-lock'}"></i></div><div class="ach-info"><h4>${ach.title}</h4><p>${ach.desc}</p><span class="reward-tag">Prêmio: ${ach.reward}</span></div>`;
        container.appendChild(card);
    });
}
function checkAchievements() {
    let any = false;
    achievementsData.forEach(ach => {
        if (!state.unlockedAchievements.includes(ach.id) && ach.check()) { state.unlockedAchievements.push(ach.id); if (ach.runBonus) ach.runBonus(); any = true; }
    });
    if (any) { saveState(); renderAchievements(); updateUiElements(); }
}
function unlockTheme(themeKey) { if (!state.unlockedThemes.includes(themeKey)) state.unlockedThemes.push(themeKey); }

// --- 13. UI MANAGER INTERFACE ---
function updateUiElements() {
    document.getElementById("global-points").innerText = state.points;
    document.getElementById("stat-wins").innerText = state.wins;
    document.getElementById("stat-losses").innerText = state.losses;
    document.getElementById("stat-draws").innerText = state.draws;
    document.getElementById("player-name").value = state.playerName;
    document.getElementById("profile-level").innerText = state.level;
    document.getElementById("profile-xp-current").innerText = state.xp;
    
    let proximaXp = state.level * 100;
    document.getElementById("profile-xp-next").innerText = proximaXp;
    document.getElementById("profile-xp-fill").style.width = `${(state.xp / proximaXp) * 100}%`;
    document.getElementById("profile-avatar-select").value = state.playerAvatar;
    document.getElementById("avatar-preview").innerHTML = `<i class="fas ${state.playerAvatar}"></i>`;

    state.unlockedThemes.forEach(t => {
        let opt = document.getElementById(`opt-theme-${t}`);
        if (opt) { opt.disabled = false; opt.innerText = t === "???" ? "???" : t.charAt(0).toUpperCase() + t.slice(1); }
    });

    document.getElementById("config-theme-select").value = state.currentTheme;
    document.getElementById("config-mode-toggle").innerText = state.baseMode === "dark" ? "Escuro" : "Claro";
    document.getElementById("config-blitz-toggle").checked = state.blitzEnabled;
    document.getElementById("config-volume").value = state.soundVolume;
    document.getElementById("history-summary").innerText = `Total de Partidas Efetuadas: ${state.totalGames}`;

    const historyLog = document.getElementById("history-log");
    if (historyLog) { historyLog.innerHTML = ""; state.history.forEach(h => { let li = document.createElement("li"); li.innerText = h; historyLog.appendChild(li); }); }
    if (document.getElementById("leaderboard-body")) document.getElementById("leaderboard-body").innerHTML = `<tr><td>1º</td><td>${state.playerName} (Você)</td><td>${state.points}</td><td>${state.wins}/${state.losses}/${state.draws}</td></tr>`;

    document.getElementById("shop-modifier-double").classList.toggle("purchased", state.modifiers.doubleOrNothing);
    document.getElementById("shop-modifier-undo").classList.toggle("purchased", state.modifiers.undoMoveAvailable);
    document.getElementById("shop-modifier-break-ai").classList.toggle("purchased", state.modifiers.breakAiPurchased);

    const snav = document.getElementById("secret-nav-item");
    if (state.secretInteracted) {
        snav.style.display = "block";
        if (state.secretDecrypted) {
            snav.innerHTML = `<i class="fas fa-user-secret"></i> Mercado Negro`;
            document.getElementById("secret-puzzle-state").style.display = "none";
            document.getElementById("secret-shop-state").style.display = "block";
        } else {
            snav.innerHTML = `<i class="fas fa-question"></i> ???`;
            document.getElementById("current-frequency").innerText = state.puzzleFrequency.toFixed(1);
            document.getElementById("secret-puzzle-state").style.display = "block";
            document.getElementById("secret-shop-state").style.display = "none";
        }
    }

    let themeString = state.currentTheme === "classico" ? `${state.currentTheme}-${state.baseMode}` : state.currentTheme;
    document.documentElement.setAttribute("data-theme", themeString);
    manageMatrixAnimation();
}

// --- 14. EVENTOS DE PAINEL ---
function initSettingsEvents() {
    document.getElementById("config-volume").addEventListener("input", (e) => { state.soundVolume = parseFloat(e.target.value); saveState(); });
    document.getElementById("config-mode-toggle").addEventListener("click", () => { state.baseMode = state.baseMode === "dark" ? "light" : "dark"; saveState(); updateUiElements(); });
    document.getElementById("config-theme-select").addEventListener("change", (e) => { state.currentTheme = e.target.value; saveState(); updateUiElements(); });
    document.getElementById("config-blitz-toggle").addEventListener("change", (e) => { state.blitzEnabled = e.target.checked; saveState(); resetGameBoard(); });
    document.getElementById("danger-reset-btn").addEventListener("click", () => { if (confirm("Deletar permanentemente todos os dados locais?")) { localStorage.removeItem("ttt_arena_save"); window.location.reload(); } });

    document.getElementById("config-theme-select").addEventListener("click", () => {
        if (!state.secretInteracted && Math.random() < 0.35) { 
            state.secretInteracted = true; saveState(); updateUiElements();
            alert("🚨 Um sinal de rádio estranho ativou uma nova aba oculta na barra de navegação superior!"); 
        }
    });
}

// --- 15. CANVAS BACKGROUND MATRIX ANIMATIONS (RESTAURADO TEMA ??? ROXO MATRIX) ---
const matrixCanvas = document.getElementById('matrix-canvas'); const mCtx = matrixCanvas ? matrixCanvas.getContext('2d') : null;
const matrixChars = "01ABCDEFGHIJKLMNOPQRSTUVWXYZｦｧｨｩｪｫｬｭ".split(""); const fontSize = 16;
let columns = 0; let rainDrops = []; let matrixAnimationLoop = null; let stars = [];

function manageMatrixAnimation() {
    if (matrixAnimationLoop) { clearInterval(matrixAnimationLoop); matrixAnimationLoop = null; }
    if (!matrixCanvas || !mCtx) return; mCtx.clearRect(0, 0, matrixCanvas.width, matrixCanvas.height);
    const activeTheme = state.currentTheme;
    
    if (activeTheme === 'matrix' || activeTheme === 'matrixsuprema' || activeTheme === '???') { 
        matrixCanvas.width = window.innerWidth; 
        matrixCanvas.height = window.innerHeight; 
        columns = Math.floor(matrixCanvas.width / fontSize); 
        rainDrops = Array(columns).fill(0); 
        
        matrixAnimationLoop = setInterval(() => { 
            mCtx.fillStyle = 'rgba(0, 0, 0, 0.05)'; 
            mCtx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height); 
            
            // Definição de cores baseadas no tema selecionado
            if (state.currentTheme === 'matrixsuprema') {
                mCtx.fillStyle = '#ff0000';
            } else if (state.currentTheme === '???') {
                mCtx.fillStyle = '#ff0055'; // Cascata magenta/roxa do Tema Secreto Original
            } else {
                mCtx.fillStyle = '#00ff00';
            }
            
            mCtx.font = fontSize + 'px monospace'; 
            for (let i = 0; i < rainDrops.length; i++) { 
                const text = matrixChars[Math.floor(Math.random() * matrixChars.length)]; 
                mCtx.fillText(text, i * fontSize, rainDrops[i] * fontSize); 
                if (rainDrops[i] * fontSize > matrixCanvas.height && Math.random() > 0.975) rainDrops[i] = 0; 
                rainDrops[i]++; 
            } 
        }, 35); 
    }
    else if (activeTheme === 'starfire') { 
        matrixCanvas.width = window.innerWidth; matrixCanvas.height = window.innerHeight; stars = []; 
        for(let i=0;i<100;i++) stars.push({x:Math.random()*matrixCanvas.width, y:Math.random()*matrixCanvas.height, size:Math.random()*2, alpha:Math.random(), speed:Math.random()*0.02}); 
        matrixAnimationLoop = setInterval(() => { 
            mCtx.fillStyle = '#050515'; mCtx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height); 
            for(let i=0;i<stars.length;i++){ 
                let s = stars[i]; mCtx.fillStyle=`rgba(255,255,255,${s.alpha})`; mCtx.beginPath(); mCtx.arc(s.x, s.y, s.size, 0, Math.PI*2); mCtx.fill(); s.alpha += s.speed; if(s.alpha>1||s.alpha<0) s.speed = -s.speed; 
            } 
        }, 40); 
    }
}

const canvas = document.getElementById('confetti-canvas'); const ctx = canvas ? canvas.getContext('2d') : null; let confetti = [];
function triggerConfettiCascade() {
    if (!canvas || !ctx) return; canvas.width = window.innerWidth; canvas.height = window.innerHeight; confetti = [];
    for (let i = 0; i < 50; i++) { confetti.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height - canvas.height, r: Math.random() * 6 + 4, d: Math.random() * canvas.height, color: `hsl(${Math.random() * 360}, 100%, 50%)`, tilt: Math.random() * 10 - 5 }); }
    let loop = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); confetti.forEach((p, idx) => { ctx.beginPath(); ctx.lineWidth = p.r; ctx.strokeStyle = p.color; ctx.moveTo(p.x + p.tilt + p.r / 2, p.y); ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2); ctx.stroke(); p.y += 3; if (p.y > canvas.height) confetti.splice(idx, 1); }); if (confetti.length > 0) requestAnimationFrame(loop); }; loop();
}

function shareApp() {
    const text = `Estou quebrando as regras no TTT Arena com ${state.points} Pontos Globais acumulações. Supere-me!`;
    if (navigator.share) navigator.share({ title: 'TTT Arena', text: text, url: window.location.href });
    else { navigator.clipboard.writeText(text); alert("Copiado!"); }
}