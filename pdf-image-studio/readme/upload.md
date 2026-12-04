# Upload PhotoZone Open Source Studio and the shared signature

1. Extract the source ZIP. Open your checkout of the open-source repository and create a feature branch with `git switch -c feature/open-source-signature`.
2. Copy the extracted pdf-image-studio and shared folders into the repository root. Merge the text-case-converter folder into the existing folder so its updated index.html sits beside the original scripts and styles.
3. Review and commit the changes from the repository root:

```powershell
git add -- shared/branding pdf-image-studio text-case-converter/index.html
git diff --cached --stat
git commit -m "feat: introduce universal PhotoZone Graphy Open Source branding"
git push -u origin feature/open-source-signature
```

Create the branch before staging or committing. Open a draft pull request on GitHub when ready. Merging to the Pages deployment branch is a separate release step.
