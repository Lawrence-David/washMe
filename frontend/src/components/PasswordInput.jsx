import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

// Password box with an eye button to show what was typed (handy on a phone keyboard).
// Takes the same props as an <input>; the type is managed here.
export default function PasswordInput(props) {
  const [shown, setShown] = useState(false);
  const label = shown ? 'Hide password' : 'Show password';
  return (
    <div className="passwordinput">
      <input
        {...props}
        type={shown ? 'text' : 'password'}
        // While shown as text, phones mustn't capitalise or "correct" the password
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="iconbtn eyebtn"
        onClick={() => setShown((s) => !s)}
        aria-label={label}
        aria-pressed={shown}
        title={label}
      >
        {shown ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
