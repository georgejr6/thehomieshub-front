import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Flag, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { REPORT_REASONS, reportContent } from '@/lib/ugc';

/** Report a clip (reel). The request shape lives in lib/ugc.js reportContent. */
const ReportDialog = ({ isOpen, onOpenChange, targetId, targetKind = 'reel' }) => {
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (isOpen) { setReason(''); setDetails(''); setBusy(false); } }, [isOpen]);

  const submit = async () => {
    if (!reason || !targetId) return;
    setBusy(true);
    try {
      await reportContent({ targetKind, targetId, reason, details });
      toast({ title: 'Report sent', description: "Thanks. We'll take a look." });
      onOpenChange(false);
    } catch (err) {
      const status = err?.response?.status;
      toast({
        title: status === 429 ? 'Already reported' : "Couldn't send the report",
        description: err?.response?.data?.message || 'Try again in a minute.',
        variant: status === 429 ? 'default' : 'destructive',
      });
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-sm" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Flag className="w-4 h-4" /> Report clip</DialogTitle>
          <DialogDescription>What's wrong with this clip?</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2" role="radiogroup" aria-label="Reason">
          {REPORT_REASONS.map((r) => (
            <button
              key={r.value}
              type="button"
              role="radio"
              aria-checked={reason === r.value}
              onClick={() => setReason(r.value)}
              className={cn(
                'block w-full text-left rounded-lg border px-3 py-2.5 text-sm transition-colors',
                reason === r.value ? 'border-primary bg-primary/10 text-foreground' : 'border-border hover:bg-muted text-muted-foreground',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={1000}
          rows={2}
          placeholder="Anything else we should know? (optional)"
          aria-label="Details"
          className="w-full rounded-md bg-muted border border-border px-3 py-2 text-sm resize-none focus:outline-none"
        />
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!reason || busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {busy && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ReportDialog;
