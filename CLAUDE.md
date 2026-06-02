# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

2D maze: generate + solve + visualize in the browser.

- **Stack:** TypeScript / Node.
- **Output:** Web (browser).
- **Milestone:** end-to-end — pick a generation algorithm, render the maze, animate a solver.

## Repository Status

Freshly initialized, no commits yet, no source files. The first scaffold will introduce the actual tooling — until then, build/test/lint commands below are **not yet known** and must be filled in once the project is bootstrapped.

## Working in This Repo

- Before generating or solving a maze, the user must confirm: which generation algorithm (DFS / Prim / Kruskal / Wilson / …), which solver (BFS / DFS / A*), grid size / aspect ratio, and animation style.
- Prefer a single small page (HTML + TS module + Canvas, no framework) unless the user asks for React/Vue/etc.
- Keep generation and solving as pure functions over a 2D grid data structure so each is independently testable; visualization is a separate layer that consumes both.

## Git Conventions

- No commit history exists yet, so no established commit-message style to mirror. Follow the global `git-workflow` rule (conventional commits: `feat:`, `fix:`, `refactor:`, etc.) for the first commit.
- Default branch is `main`. No remotes are configured.
