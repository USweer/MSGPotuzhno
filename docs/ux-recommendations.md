# UX Recommendations — Messenger Potuzhno

## Стилистика

- **Dark mode по умолчанию**: тёмный фон `#0a0a0f`, акцентный gradient `#6c5ce7 → #a29bfe`
- **Glassmorphism**: полупрозрачные панели с `backdrop-filter: blur(20px)`, тонкая граница `rgba(255,255,255,0.08)`
- **Типографика**: Inter / Outfit, вес 400–600, anti-aliased
- **Иконки**: Lucide или Phosphor — тонкие, линейные
- **Анимации**: плавные `ease-out` переходы 200–300ms, scale при hover

## Элементы интерфейса

- **Sidebar**: список чатов с аватарами, preview последнего сообщения, unread badge с glow
- **Chat area**: сообщения в «пузырях», свои — справа (accent gradient), чужие — слева (glass)
- **Input bar**: rounded input, кнопки attach/voice/send с hover-эффектами
- **Typing indicator**: три пульсирующих точки с animation-delay
- **Online status**: зелёный dot с subtle pulse анимацией

## Элементы приватности

- 🔒 **Lock badge** рядом с именем чата — показывает что E2E шифрование активно
- 🛡️ **Shield icon** в header — при нажатии показывает fingerprint ключей (для верификации)
- ⏱️ **Self-destruct таймер** — возможность установить auto-delete для сообщений
- 👁️ **Скрытие preview** — в настройках можно отключить preview сообщений в sidebar
- 🔑 **Key verification** — QR-код для сравнения ключей при личной встрече
- 📵 **Screenshot protection** — CSS `user-select: none` + предупреждение

## Адаптивный дизайн

- Mobile-first: sidebar скрывается, chat на полный экран
- Swipe gestures: влево — назад к списку чатов
- Bottom nav на мобильных: Chats / Calls / Settings
