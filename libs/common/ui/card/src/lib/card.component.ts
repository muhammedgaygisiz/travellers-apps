import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonCard } from '@ionic/angular';

@Component({
  selector: 'ta-card',
  templateUrl: './card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonCard],
})
export class CardComponent {}
