import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PracticeHomePage from './PracticeHomePage.jsx';
import { renderWithApp } from './testUtils.jsx';

const catalog = {
  components: [],
  papers: [
    {
      paper: 'rue',
      labelEs: 'Reading y Use of English',
      types: [
        { type: 'rue.p2', part: 2, component: 'use-of-english', titleEs: 'Parte 2', descriptionEs: 'Completa cada hueco.', taskCount: 2, questionCount: 8, completedTasks: 1, accuracy: 0.75 },
      ],
    },
    { paper: 'listening', labelEs: 'Listening', types: [] },
    { paper: 'writing', labelEs: 'Writing', types: [] },
    { paper: 'speaking', labelEs: 'Speaking', types: [] },
  ],
};
const tasks = {
  items: [
    { id: 'rue-p2-001', type: 'rue.p2', title: 'A day out', difficulty: 2, tags: [], questionCount: 8, status: 'completed', bestScore: 6, maxScore: 8, lastActivityAt: 1 },
    { id: 'rue-p2-002', type: 'rue.p2', title: 'Second text', difficulty: 2, tags: [], questionCount: 8, status: 'new', bestScore: null, maxScore: 8, lastActivityAt: null },
  ],
};
const album = {
  pages: [
    {
      id: 'rue.p2',
      stickers: [
        { number: 4, taskId: 'rue-p2-001', title: 'A day out', obtainedAt: 5, score: 6, maxScore: 8, component: 'use-of-english', isNew: false },
        { number: 5, taskId: 'rue-p2-002', title: 'Second text', obtainedAt: null, score: null, maxScore: null, component: 'use-of-english', isNew: false },
      ],
    },
  ],
};

describe('PracticeHomePage', () => {
  it('shows each part as an album page with its sticker, its slot and the next task to start', async () => {
    renderWithApp(<PracticeHomePage />, {
      path: '/practice',
      api: { getCatalog: async () => catalog, listTasks: async () => tasks, getAlbum: async () => album },
    });
    expect(await screen.findByRole('heading', { name: /Part 2/ })).toBeInTheDocument();
    expect(screen.getByText('1 de 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cromo 4, Part 2, A day out, 6 de 8' })).toHaveAttribute('href', '#/practice/task/rue-p2-001');
    expect(screen.getByRole('link', { name: /Cromo 5, por conseguir/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Empezar 005/ })).toHaveAttribute('href', '#/practice/task/rue-p2-002');
  });

  it('links to the AI generated exercises from Reading and Use of English only', async () => {
    renderWithApp(<PracticeHomePage />, {
      path: '/practice',
      api: { getCatalog: async () => catalog, listTasks: async () => tasks, getAlbum: async () => album },
    });
    expect(await screen.findByRole('link', { name: 'Ejercicios generados por IA' })).toHaveAttribute('href', '#/practice/generated');
  });

  it('reports a load failure with a retry button', async () => {
    renderWithApp(<PracticeHomePage />, {
      path: '/practice',
      api: {
        getCatalog: async () => {
          throw new Error('boom');
        },
        listTasks: async () => tasks,
        getAlbum: async () => album,
      },
    });
    expect(await screen.findByText('No he podido cargar la práctica', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
