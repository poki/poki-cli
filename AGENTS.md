# Repository instructions

- Commit messages must use at most 80 characters per line, including the subject
  and body.

- `games update` accepts up to 4096 Unicode code points in
  `suggested_description` through both `--suggested-description` and `--data`.
- Game settings accept a main genre and one to seven distinct additional
  categories. Player Fit and Playtests use the saved Game settings at creation.
  Existing selections over eight remain usable until edited. Neither test
  command accepts category overrides through flags or --data.
- Playtest replacement checks the current Game settings with the API before
  cancellation and during dry runs. Only explicit validation success allows
  cancellation. Replacement remains non-atomic.
