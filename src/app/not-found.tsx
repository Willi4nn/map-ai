// A 404 padrão do Next usa um <style> sem nonce, que a CSP bloqueia.
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center">
      <h1>Página não encontrada</h1>
    </main>
  );
}
