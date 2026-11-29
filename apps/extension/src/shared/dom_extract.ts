export interface ExtractedPageSnapshot {
  mainText: string;
  fullText: string;
  progressLines: string[];
}

/**
 * 必须保持完全自包含（不依赖外部模块变量），以便直接传入 chrome.scripting.executeScript({ func })
 * 在目标页面上下文中穿透 Shadow DOM、优先提取主内容区并读取进度条 ARIA 属性。
 */
export function extractPageSnapshot(): ExtractedPageSnapshot {
  const collectTextAndProgress = (root: Node, progressOut: string[]): string => {
    const chunks: string[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const val = (node.textContent || "").trim();
        if (val) chunks.push(val);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      const tag = el.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return;

      const role = el.getAttribute("role");
      if (role === "progressbar" || tag === "PROGRESS") {
        const now = el.getAttribute("aria-valuenow") || (el as HTMLProgressElement).value;
        const max = el.getAttribute("aria-valuemax") || (el as HTMLProgressElement).max || "100";
        const label =
          el.getAttribute("aria-label") ||
          el.getAttribute("title") ||
          el.parentElement?.textContent?.trim().slice(0, 60) ||
          "progress";
        if (now !== null && now !== undefined && String(now).trim() !== "") {
          progressOut.push(
            `[PROGRESSBAR label=${label.replace(/\s+/g, " ")} value=${now} max=${max}]`
          );
        }
      }

      if ((el as HTMLElement).shadowRoot) {
        for (const child of Array.from((el as HTMLElement).shadowRoot!.childNodes)) {
          walk(child);
        }
      }
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
    };
    walk(root);
    return chunks.join("\n");
  };

  const progressLines: string[] = [];
  const mainSelector =
    'main, [role="main"], mat-sidenav-content, .usage-container, c-wiz[data-p]';
  const mainEl = document.querySelector(mainSelector);
  const mainRaw = mainEl
    ? ((mainEl as HTMLElement).innerText || "").trim() ||
      collectTextAndProgress(mainEl, progressLines)
    : "";

  const bodyProgress: string[] = [];
  const bodyInner = (document.body?.innerText || "").trim();
  const shadowBody = document.body ? collectTextAndProgress(document.body, bodyProgress) : "";

  // 合并标准 innerText 与穿透 Shadow DOM 得到的补充文本（针对 Colab 等 Lit/Polymer 页面）
  const fullText =
    shadowBody.length > bodyInner.length + 20 ? `${bodyInner}\n${shadowBody}` : bodyInner || shadowBody;

  const mergedProgress = Array.from(new Set([...progressLines, ...bodyProgress]));

  return {
    mainText: mainRaw,
    fullText,
    progressLines: mergedProgress,
  };
}
