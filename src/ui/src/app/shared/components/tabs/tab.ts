import { Directive, inject, input, TemplateRef } from '@angular/core';

@Directive({
  selector: 'ng-template[appTab]',
})
export class Tab {
  readonly label = input.required<string>({ alias: 'appTab' });
  readonly template = inject(TemplateRef<unknown>);
}
