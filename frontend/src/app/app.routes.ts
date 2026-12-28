import { Routes } from '@angular/router';
import { LandingPage } from './landing/landing-page/landing-page';

export const routes: Routes = [
  { path: '', component: LandingPage },
  {
    path: 'journal',
    loadComponent: () => import('./journal/journal-page/journal-page').then((m) => m.JournalPage),
  },
  { path: '**', redirectTo: '' },
];
