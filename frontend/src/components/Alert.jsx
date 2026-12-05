export default function Alert({ kind = 'err', children }) {
  if (!children) return null;
  return (
    <div className={`alert ${kind}`} role={kind === 'err' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
