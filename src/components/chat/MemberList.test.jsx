import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MemberList from './MemberList';

const state = (members) => ({ roles: [], presence: {}, members });

describe('MemberList', () => {
  it('puts new Discord joins first, newest on top', () => {
    const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
    render(<MemberList state={state([
      { id: '1', displayName: 'Regular' },
      { id: '2', displayName: 'Older', discordJoinedAt: ago(50) },
      { id: '3', displayName: 'Newest', discordJoinedAt: ago(2) },
    ])} />);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['New in the Discord — 2', 'Offline — 1']);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      expect.stringContaining('Newestjoined 2h ago'), expect.stringContaining('Olderjoined 2d ago'), expect.stringContaining('Regular'),
    ]);
  });
  it('keeps an online newcomer in the normal groups too', () => {
    render(<MemberList state={{ roles: [], presence: { 1: 'online' }, members: [{ id: '1', displayName: 'Fresh', discordJoinedAt: new Date().toISOString() }] }} />);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['New in the Discord — 1', 'Online — 1']);
  });
  it('is unchanged when nobody is new', () => {
    render(<MemberList state={state([{ id: '1', displayName: 'Regular' }])} />);
    expect(screen.queryByText(/New in the Discord/)).toBeNull();
  });
});
