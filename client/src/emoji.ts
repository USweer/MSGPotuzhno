// Emoji Picker

const EMOJI_CATEGORIES: { name: string; icon: string; emojis: string[] }[] = [
  {
    name: 'Smileys', icon: '😊',
    emojis: ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','😊','😇','🥰','😍','🤩','😘','😗','😚','😙','😋','😛','😜','🤪','😝','🤑','🤗','🤭','🤫','🤔','🤐','🤨','😐','😑','😶','😏','😒','🙄','😬','😮‍💨','🤥','😌','😔','😪','🤤','😴','😷','🤒','🤕','🤢','🤮','🥵','🥶','🥴','😵','🤯','🤠','🥳','🥸','😎','🤓','🧐','😕','😟','🙁','☹️','😮','😯','😲','😳','🥺','😦','😧','😨','😰','😥','😢','😭','😱','😖','😣','😞','😓','😩','😫','🥱','😤','😡','😠','🤬','😈','👿','💀','☠️','💩','🤡','👹','👺','👻','👽','👾','🤖'],
  },
  {
    name: 'Gestures', icon: '👋',
    emojis: ['👋','🤚','🖐️','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💪','🦾','🦵','🦶'],
  },
  {
    name: 'Hearts', icon: '❤️',
    emojis: ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','♥️','🫶'],
  },
  {
    name: 'Objects', icon: '🔮',
    emojis: ['🔒','🔑','🛡️','⚡','🔥','💎','🎯','🎮','🎧','📱','💻','🖥️','⌨️','🖱️','📷','📹','🎬','📡','🔔','📎','🗂️','📁','✉️','📩','📨','📧','💬','🗨️','🗯️','💭','🕐','⏰','🌐','🚀','✈️','🏠','⭐','🌙','☀️','🌈'],
  },
  {
    name: 'Symbols', icon: '✅',
    emojis: ['✅','❌','⭕','❗','❓','‼️','⁉️','💯','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🔶','🔷','🔸','🔹','▶️','⏩','◀️','⏪','🔼','🔽','⏫','⏬','➡️','⬅️','⬆️','⬇️','↗️','↘️','↙️','↖️','↩️','↪️','♻️','✨','🎉','🎊'],
  },
];

export function createEmojiPicker(onSelect: (emoji: string) => void): HTMLElement {
  const picker = document.createElement('div');
  picker.className = 'emoji-picker';
  picker.innerHTML = `
    <div class="emoji-picker-header">
      <div class="emoji-tabs">
        ${EMOJI_CATEGORIES.map((c, i) => `<button class="emoji-tab ${i === 0 ? 'active' : ''}" data-idx="${i}">${c.icon}</button>`).join('')}
      </div>
    </div>
    <div class="emoji-grid" id="emoji-grid"></div>
  `;

  function renderCategory(idx: number) {
    const grid = picker.querySelector('#emoji-grid')! as HTMLElement;
    grid.innerHTML = EMOJI_CATEGORIES[idx].emojis.map(e => `<button class="emoji-item">${e}</button>`).join('');
    grid.querySelectorAll('.emoji-item').forEach(btn => {
      btn.addEventListener('click', () => onSelect(btn.textContent!));
    });
    picker.querySelectorAll('.emoji-tab').forEach((tab, i) => {
      tab.classList.toggle('active', i === idx);
    });
  }

  picker.querySelectorAll('.emoji-tab').forEach(tab => {
    tab.addEventListener('click', () => renderCategory(Number(tab.getAttribute('data-idx'))));
  });

  renderCategory(0);
  return picker;
}
