// Opens the Homies AI panel (components/HomiesAIBubble.jsx, mounted once in App) from anywhere.
export const OPEN_AI_EVENT = 'hh:open-ai';
export const openAskAI = () => window.dispatchEvent(new Event(OPEN_AI_EVENT));
