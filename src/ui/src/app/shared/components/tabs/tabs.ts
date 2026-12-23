import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, contentChildren, input, model } from '@angular/core';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';

import { Tab } from './tab';

@Component({
  selector: 'app-tabs',
  imports: [MatTab, MatTabContent, MatTabGroup, NgTemplateOutlet],
  templateUrl: './tabs.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tabs {
  readonly selectedIndex = model(0);
  readonly label = input.required<string>();
  protected readonly tabs = contentChildren(Tab);
}
