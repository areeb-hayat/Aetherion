import { Component, type ReactNode } from 'react';
import { openingGone } from '@/features/menu/opening';
import { Button, Modal } from '@/ui/kit';

/** If a screen cannot be drawn, the player is told so and can go on, instead of looking at an empty window. Every turn that ended is on the disk (lib/saveGame). */
export class SafetyNet extends Component<{ children: ReactNode }, { broke: boolean }> {
  state = { broke: false };
  static getDerivedStateFromError() { return { broke: true }; }
  componentDidCatch(e: unknown) { openingGone(); console.error('[screen]', e); }
  render() {
    if (!this.state.broke) return this.props.children;
    return (
      <Modal title="The game tripped" footer={<Button kind="primary" onClick={() => location.reload()}>Open it again</Button>}>
        <div data-testid="safety-net" className="space-y-2 text-th-row text-th-ink">
          <p>Something could not be shown. Nothing is lost: the campaign is saved after every turn.</p>
          <p>Open the game again and press Continue. If it trips at the same place, choose Load and take the turn before.</p>
        </div>
      </Modal>
    );
  }
}
