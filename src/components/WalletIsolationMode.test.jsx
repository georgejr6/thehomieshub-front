import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

vi.mock('@/api/homieshub', () => ({ default: { get: vi.fn(async () => ({ data: { result: { walletPoints: 1250, items: [] } } })), post: vi.fn() } }));
vi.mock('@/contexts/WalletContext', () => ({ useWallet: () => ({ walletMode: { active: true }, exitWalletMode: vi.fn(), minimizeWalletMode: vi.fn(), connectedWallet: null, disconnectWallet: vi.fn() }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { _id: 'u1' } }) }));
vi.mock('@/components/WalletConnectModal', () => ({ default: () => null }));
vi.mock('@/components/CreatorStudio/PayoutConnect', () => ({ default: () => <div>real payout setup</div> }));

import WalletIsolationMode from './WalletIsolationMode';

const Where = () => { const l = useLocation(); return <output data-testid="url">{l.pathname + l.search}</output>; };
const open = (url) => render(
  <MemoryRouter initialEntries={[url]}><Where /><Routes><Route path="/wallet/*" element={<WalletIsolationMode />} /></Routes></MemoryRouter>
);

describe('wallet shows only real account data', () => {
  beforeEach(() => vi.clearAllMocks());

  it('overview has no invented stats', async () => {
    open('/wallet');
    expect((await screen.findAllByText('1,250')).length).toBeGreaterThan(0);
    expect(screen.queryByText('+2.4k')).toBeNull();
    expect(screen.queryByText('Minted Moments')).toBeNull();
  });

  it('earnings uses the real payout setup, with no invented payouts', async () => {
    open('/wallet/earnings');
    expect(await screen.findByText('real payout setup')).toBeTruthy();
    expect(screen.queryByText(/4242/)).toBeNull();
    expect(screen.queryByText('Request Payout')).toBeNull();
  });

  it('sends people back from Stripe to the earnings tab', async () => {
    open('/wallet?payout_success=1');
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/wallet/earnings?payout_success=1'));
    expect(await screen.findByText('real payout setup')).toBeTruthy();
  });
});
