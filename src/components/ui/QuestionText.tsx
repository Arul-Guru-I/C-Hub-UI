import React from 'react';
import ReactMarkdown from 'react-markdown';
import './QuestionText.css';

/**
 * Renders a quiz question that may carry a fenced code block
 * ("What is printed?\n\n```python\n...\n```"). Only light formatting is allowed;
 * links and images in question text are shown as plain text.
 */
const QuestionText: React.FC<{ text: string; className?: string }> = ({ text, className }) => (
  <div className={`question-text ${className ?? ''}`}>
    <ReactMarkdown
      allowedElements={['p', 'pre', 'code', 'strong', 'em', 'br', 'ul', 'ol', 'li']}
      unwrapDisallowed
    >
      {text}
    </ReactMarkdown>
  </div>
);

export default QuestionText;
