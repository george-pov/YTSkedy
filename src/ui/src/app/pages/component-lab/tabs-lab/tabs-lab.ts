import { ChangeDetectionStrategy, Component } from '@angular/core';

import { LabExample } from 'src/app/pages/component-lab/shared/lab-example/lab-example';
import { LabPage } from 'src/app/pages/component-lab/shared/lab-page/lab-page';
import { Tab } from 'src/app/shared/components/tabs/tab';
import { Tabs } from 'src/app/shared/components/tabs/tabs';

@Component({
  selector: 'app-tabs-lab',
  imports: [LabExample, LabPage, Tab, Tabs],
  templateUrl: './tabs-lab.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsLab {}
