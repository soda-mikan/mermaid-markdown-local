# Changelog

All notable changes to this project will be documented in this file.

## 0.3.0 - 2026-12-06

- Added local Viewer zoom from 50% to 200%, keeping the document centered and all edges scrollable.
- Added a draggable and keyboard-accessible Editor/Viewer divider with saved split ratios.
- Fixed viewport overflow from minimum pane heights on small or browser-zoomed windows.
- Wrapped long text and table cells inside the preview width.
- Kept display zoom separate from text-size and document-export settings.

## 0.2.0 - 2026-09-27

- Matched the Quiet Light Mermaid palette to VS Code's neutral nodes and blue connectors.
- Added four text-size presets for the editor, Viewer, Mermaid, and exports.
- Added optional local `.docx` templates using a standalone `{{CONTENT}}` placeholder.
- Preserved template page settings, headers, footers, and Word styles during export.
- Rejected macro-enabled, oversized, malformed, and externally linked Word templates.

## 0.1.0 - 2026-09-21

- Added a two-pane Markdown editor and viewer.
- Added Mermaid rendering with selectable color themes, including Quiet Light.
- Added viewer-only mode and a collapsible Markdown cheat sheet.
- Added local file open, overwrite save, and save-as support.
- Added PDF, PNG, Word, and PowerPoint export.
- Packaged the complete application as one offline HTML file.
