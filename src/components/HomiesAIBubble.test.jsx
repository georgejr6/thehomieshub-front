import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/contexts/MediaContext', () => ({ useMedia: () => ({ hasEnteredMediaMode: false, currentTrack: null }) }));
import HomiesAIBubble from './HomiesAIBubble';
import { openAskAI } from '@/lib/askAI';

const show = (path) => render(<MemoryRouter initialEntries={[path]}><HomiesAIBubble /></MemoryRouter>);
const bubble = () => screen.queryByLabelText('Ask the Homies AI');

describe('HomiesAIBubble', () => {
  beforeEach(() => sessionStorage.clear());
  it('hides the floating button on phones', () => {
    show('/browse');
    expect(bubble().parentElement.className).toMatch(/\bhidden md:block\b/);
  });
  it.each(['/wallet', '/wallet/purchase', '/chat'])('has no floating button on %s but the side nav still opens the panel', (p) => {
    show(p);
    expect(bubble()).toBeNull();
    act(() => openAskAI());
    expect(screen.getByRole('dialog', { name: 'Homies AI' })).toBeTruthy();
  });
  it('still opens from the side nav after the button was dismissed', () => {
    sessionStorage.setItem('hh_ai_bubble_off', '1');
    show('/browse');
    expect(bubble()).toBeNull();
    act(() => openAskAI());
    expect(screen.getByRole('dialog', { name: 'Homies AI' })).toBeTruthy();
  });
});
