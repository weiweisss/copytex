// LaTeX公式复制助手 - 悬浮层版本
(function() {
  'use strict';

  let floatingButton = null;
  let currentFormula = null;

  // 存放原始 TeX 源码的属性，按可信度排序
  const SOURCE_ATTRS = ['data-math-source', 'data-latex', 'data-tex'];

  function readSourceAttr(el) {
    if (!el || !el.getAttribute) return null;
    for (const attr of SOURCE_ATTRS) {
      const value = el.getAttribute(attr);
      if (value && value.trim()) return value.trim();
    }
    // aria-label 也可能是无障碍描述而非公式，要求含反斜杠才采信
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.includes('\\')) return ariaLabel.trim();
    return null;
  }

  // 源码属性未必挂在渲染节点上，需在自身、后代、有限层祖先中查找
  function findSourceAttr(element) {
    const own = readSourceAttr(element);
    if (own) return own;

    const descendant = element.querySelector &&
      element.querySelector('[data-math-source], [data-latex], [data-tex], [aria-label]');
    if (descendant) {
      const value = readSourceAttr(descendant);
      if (value) return value;
    }

    // 祖先只向上找 5 层，再往上就可能抓到整段消息而非单个公式
    let current = element.parentElement;
    let depth = 0;
    while (current && depth < 5) {
      const value = readSourceAttr(current);
      if (value) return value;
      current = current.parentElement;
      depth++;
    }
    return null;
  }

  // 取不到真实源码时返回 null，不再由渲染结果反猜（那会静默产生错误公式）
  function extractLatex(element) {
    const attrSource = findSourceAttr(element);
    if (attrSource) return attrSource;

    const mathJaxScript = element.querySelector('script[type*="math/tex"]');
    if (mathJaxScript) return mathJaxScript.textContent.trim();

    const katexAnnotation = element.querySelector('annotation[encoding="application/x-tex"]');
    if (katexAnnotation) return katexAnnotation.textContent.trim();

    const text = element.textContent.trim();
    if (text.startsWith('$') && text.endsWith('$') && text.length > 2) return text;

    return null;
  }

  function formatLatex(latex) {
    const inline = latex.match(/^\\{1,2}\(([\s\S]*?)\\{1,2}\)$/);
    if (inline) return '$' + inline[1].trim() + '$';
    if ((latex.startsWith('$') && latex.endsWith('$')) ||
        (latex.startsWith('\\[') && latex.endsWith('\\]'))) return latex;
    return '$' + latex + '$';
  }

  function createFloatingButton() {
    if (floatingButton) return floatingButton;
    const button = document.createElement('button');
    button.className = 'latex-floating-copy-btn';
    button.innerHTML = '复制';
    button.title = '复制LaTeX代码';
    button.style.cssText = `
      position: fixed !important;
      padding: 6px 14px !important;
      background: rgba(0, 0, 0, 0.75) !important;
      color: white !important;
      border: 1px solid rgba(255, 255, 255, 0.2) !important;
      border-radius: 20px !important;
      cursor: pointer !important;
      font-size: 11px !important;
      font-weight: 500 !important;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
      z-index: 10000 !important;
      display: none !important;
      pointer-events: auto !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2) !important;
      backdrop-filter: blur(8px) !important;
      transition: all 0.2s ease !important;
    `;
    button.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!currentFormula) return;

      const showState = (text, background) => {
        button.innerHTML = text;
        button.style.background = background;
        setTimeout(() => {
          button.innerHTML = '复制';
          button.style.background = 'rgba(0, 0, 0, 0.75)';
        }, 1500);
      };

      const latex = extractLatex(currentFormula);
      if (!latex) {
        showState('无源码', 'rgba(244, 67, 54, 0.8)');
        return;
      }
      try {
        await navigator.clipboard.writeText(formatLatex(latex));
        showState('已复制', 'rgba(76, 175, 80, 0.8)');
      } catch (err) {
        console.error('复制失败:', err);
        showState('失败', 'rgba(244, 67, 54, 0.8)');
      }
    });
    document.body.appendChild(button);
    floatingButton = button;
    return button;
  }

  function showFloatingButton(formula) {
    const button = createFloatingButton();
    currentFormula = formula;
    // position: fixed 以视口为基准，getBoundingClientRect 已是视口坐标，不能再叠加滚动量
    const rect = formula.getBoundingClientRect();
    const buttonWidth = 50;
    let left = rect.right + 5;
    let top = rect.top - 2;
    if (left + buttonWidth > window.innerWidth) {
      left = rect.left - buttonWidth - 5;
    }
    if (top < 0) {
      top = rect.bottom + 2;
    }
    button.style.left = left + 'px';
    button.style.top = top + 'px';
    button.style.display = 'block';
  }

  function hideFloatingButton() {
    if (floatingButton) floatingButton.style.display = 'none';
    currentFormula = null;
  }

  // 修复：更健壮的数学公式识别
  function isMathFormula(element) {
    // 只处理元素节点
    if (!element || element.nodeType !== 1) return false;

    // 可能的类名集合
    const mathClasses = ['katex', 'katex-display', 'MathJax', 'MathJax_Display', 'math-container'];

    // 优先使用 classList
    if (element.classList && element.classList.length) {
      for (const cls of mathClasses) {
        if (element.classList.contains(cls)) return true;
      }
    }

    // 归一化 className（处理 SVGAnimatedString）
    let rawClassName = '';
    if (typeof element.className === 'string') {
      rawClassName = element.className;
    } else if (element.className && typeof element.className.baseVal === 'string') {
      rawClassName = element.className.baseVal; // SVG
    }

    if (rawClassName) {
      // 直接匹配关键模式
      if (/(^|\s)(katex|katex-display|MathJax|MathJax_Display|math-container)(\s|$)/.test(rawClassName)) {
        return true;
      }
      if (/\b(math-|equation|formula)\b/.test(rawClassName)) {
        return true;
      }
    }

    // 标签名
    if (element.tagName && typeof element.tagName === 'string') {
      if (element.tagName.toLowerCase() === 'math') return true;
    }

    // 属性
    if (element.hasAttribute && (element.hasAttribute('data-latex') || element.hasAttribute('data-tex'))) {
      return true;
    }

    return false;
  }

  function findOutermostMathElement(element) {
    if (!element || element.nodeType !== 1) return null;
    let current = element;
    let outermost = null;
    let depth = 0;
    while (current && depth < 20) { // 增加一点深度限制
      if (isMathFormula(current)) outermost = current;
      current = current.parentElement;
      depth++;
    }
    return outermost;
  }

  function addEventListeners() {
    let lastMathElement = null;
    document.addEventListener('mouseover', (e) => {
      const element = e.target;
      const mathElement = findOutermostMathElement(element);
      if (mathElement && mathElement !== lastMathElement) {
        lastMathElement = mathElement;
        showFloatingButton(mathElement);
      }
    });

    document.addEventListener('mouseout', (e) => {
      const element = e.target;
      const relatedTarget = e.relatedTarget;
      if (floatingButton && !floatingButton.contains(relatedTarget)) {
        const currentMathElement = findOutermostMathElement(element);
        const relatedMathElement = relatedTarget ? findOutermostMathElement(relatedTarget) : null;
        if (currentMathElement && currentMathElement !== relatedMathElement) {
          setTimeout(() => {
            if (floatingButton && !floatingButton.matches(':hover')) {
              hideFloatingButton();
              lastMathElement = null;
            }
          }, 100);
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (floatingButton && !floatingButton.contains(e.target)) {
        hideFloatingButton();
        lastMathElement = null;
      }
    });
  }

  function init() {
    addEventListeners();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
