import { TestBed } from '@angular/core/testing';
import type { Spot } from 'model';
import { SpotSheetModalComponent } from '../spot-sheet-modal.component';

describe(SpotSheetModalComponent.name, () => {
  it('passes the spot and its distance on, and reports a close', () => {
    TestBed.overrideComponent(SpotSheetModalComponent, {
      set: { template: '', imports: [] },
    });
    const fixture = TestBed.createComponent(SpotSheetModalComponent);
    const spot = { placeId: 'p', name: 'Jay Fai' } as Spot;
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentRef.setInput('spot', spot);
    fixture.componentRef.setInput('distance', '1.00');

    fixture.componentInstance.closed.emit();

    expect(fixture.componentInstance.spot()).toBe(spot);
    expect(fixture.componentInstance.distance()).toBe('1.00');
    expect(closed).toHaveBeenCalled();
  });
});
