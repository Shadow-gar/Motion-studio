import { DECKS } from '../../decks/registry';
import { useStudioStore } from '../../state/useStudioStore';

export function DeckRail() {
  const activeDeckId = useStudioStore((state) => state.project.activeDeckId);
  const setActiveDeck = useStudioStore((state) => state.setActiveDeck);
  return <nav className="deck-rail" aria-label="Motion Studio Decks">{DECKS.map((deck) => <button key={deck.id} className={deck.id === activeDeckId ? 'deck-button active' : 'deck-button'} onClick={() => setActiveDeck(deck.id)} aria-current={deck.id === activeDeckId ? 'page' : undefined}><span>{deck.number}</span><b>{deck.name}</b><i className={deck.status} /></button>)}</nav>;
}
