// ============================================================
// IschiaBus – Chatbot (base; addestramento in arrivo)
// ============================================================

/**
 * Knowledge base minimale – sostituibile / estendibile con il tuo training.
 * Ogni entry: keywords (match), answer (risposta).
 */
const KB = [
  {
    keywords: ['ciao', 'salve', 'hey', 'buongiorno', 'buonasera', 'hola'],
    answer: 'Ciao! Sono l’assistente di IschiaBus. Posso aiutarti su fermate, orari della 198, tracciamento e notifiche. Cosa ti serve?'
  },
  {
    keywords: ['orari', 'orario', 'partenze', 'quando parte', 'prossima'],
    answer: 'Gli orari teorici EAV li trovi aprendo una fermata sulla mappa: compaiono le prossime partenze. Sono orari di tabella, non in tempo reale.'
  },
  {
    keywords: ['fermata', 'fermate', 'dove scendo', 'dove salgo'],
    answer: 'Sulla mappa vedi le fermate della linea 198. Cercane una dalla barra in alto oppure toccane una sul punto rosso/blu.'
  },
  {
    keywords: ['traccia', 'tracciamento', 'gps', 'condividere', 'aiutare'],
    answer: 'Per tracciare il bus: apri il menu ☰, accedi e premi “SI, SONO SULLA 198”. Devi essere entro circa 150 m da un bus o una fermata. La posizione è anonima e si ferma quando scendi.'
  },
  {
    keywords: ['notific', 'campanella', 'avvis'],
    answer: 'Tocca la campanella in alto per attivare gli avvisi. Ti avvisa quando, rispetto alla tua posizione, è il momento di andare a prendere il bus (stimando fermata e bus più vicini).'
  },
  {
    keywords: ['indicazioni', 'percorso', 'cammin', 'a piedi', 'navig'],
    answer: 'Apri una fermata e premi “Indicazioni”: il percorso a piedi resta in app, sulla strada, con distanza e tempo stimato.'
  },
  {
    keywords: ['linea', '198', 'circolare'],
    answer: 'Questa app segue la linea EAV 198 (circolare) sull’isola d’Ischia. Fermate e orari sono collegati a quella linea.'
  },
  {
    keywords: ['account', 'login', 'registr', 'password', 'acced'],
    answer: 'Account dal menu ☰: puoi accedere o registrarti. Serve solo se vuoi aiutare col tracciamento del bus. La mappa resta libera per tutti.'
  },
  {
    keywords: ['privacy', 'anonim', 'dati', 'posizione'],
    answer: 'La posizione in tracciamento è anonima, solo mentre sei a bordo, e si cancella automaticamente entro 2 ore. Non serve per solo consultare la mappa.'
  },
  {
    keywords: ['grazie', 'ok grazie', 'perfetto'],
    answer: 'Prego! Se ti serve altro su fermate, orari o tracciamento, chiedi pure.'
  }
];

const FALLBACK =
  'Non ho ancora una risposta precisa su questo. Presto arriverà l’addestramento completo. Intanto prova a chiedere di: orari, fermate, tracciamento, notifiche o indicazioni.';

export function replyTo(message) {
  const q = (message || '').toLowerCase().trim();
  if (!q) return 'Scrivi pure la tua domanda.';

  let best = null;
  let bestScore = 0;
  for (const entry of KB) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (q.includes(kw)) score += kw.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  return bestScore > 0 ? best.answer : FALLBACK;
}

export function initChatbot() {
  const fab = document.getElementById('chat-fab');
  const panel = document.getElementById('chat-panel');
  const closeBtn = document.getElementById('chat-close');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const messages = document.getElementById('chat-messages');
  if (!fab || !panel || !form || !input || !messages) return;

  const open = () => {
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    fab.classList.add('open');
    setTimeout(() => input.focus(), 200);
  };
  const close = () => {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    fab.classList.remove('open');
  };

  fab.addEventListener('click', () => {
    if (panel.classList.contains('open')) close();
    else open();
  });
  closeBtn?.addEventListener('click', close);

  function addBubble(text, who) {
    const div = document.createElement('div');
    div.className = `chat-bubble ${who}`;
    div.textContent = text;
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
  }

  if (!messages.dataset.seeded) {
    addBubble(
      'Ciao! Sono l’assistente IschiaBus. Chiedimi di fermate, orari 198, tracciamento o notifiche. (Addestramento in arrivo.)',
      'bot'
    );
    messages.dataset.seeded = '1';
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    addBubble(text, 'user');
    input.value = '';
    setTimeout(() => {
      addBubble(replyTo(text), 'bot');
    }, 280);
  });
}
