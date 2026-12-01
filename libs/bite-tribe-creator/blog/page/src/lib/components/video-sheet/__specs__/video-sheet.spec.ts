import { Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { VideoSheetComponent } from '../video-sheet';

@Pipe({ name: 'transloco' })
class MockTranslocoPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

describe(VideoSheetComponent.name, () => {
  let fixture: ComponentFixture<VideoSheetComponent>;

  const byTestId = (id: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  const type = (value: string): void => {
    (
      fixture.componentInstance as unknown as {
        onInput: (value: string) => void;
      }
    ).onInput(value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideIonicAngular()] })
      .overrideComponent(VideoSheetComponent, {
        remove: { imports: [TranslocoPipe] },
        add: { imports: [MockTranslocoPipe] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(VideoSheetComponent);
    fixture.componentRef.setInput(
      'thumbnail',
      (id: string) => `thumb-${id}.jpg`,
    );
    fixture.detectChanges();
  });

  it('offers nothing to add before a link is pasted', () => {
    expect(byTestId('blog-video-preview')).toBeNull();
    expect(byTestId('blog-video-error')).toBeNull();
    expect((byTestId('blog-video-add') as HTMLIonButtonElement).disabled).toBe(
      true,
    );
  });

  it('shows the thumbnail of a YouTube link and adds its video id', () => {
    const added: string[] = [];
    fixture.componentInstance.addVideo.subscribe((id) => added.push(id));

    type('https://youtu.be/dQw4w9WgXcQ?si=x');

    expect(byTestId('blog-video-preview')?.querySelector('img')?.src).toContain(
      'thumb-dQw4w9WgXcQ.jpg',
    );
    byTestId('blog-video-add')?.click();
    fixture.detectChanges();

    expect(added).toEqual(['dQw4w9WgXcQ']);
    expect(byTestId('blog-video-preview')).toBeNull();
  });

  it('says a link names no YouTube video', () => {
    type('https://vimeo.com/123');

    expect(byTestId('blog-video-error')).not.toBeNull();
    expect((byTestId('blog-video-add') as HTMLIonButtonElement).disabled).toBe(
      true,
    );
  });
});
