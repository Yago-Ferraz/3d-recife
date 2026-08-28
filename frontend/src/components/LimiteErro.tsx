import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Captura erro de renderização e mostra a mensagem, em vez de deixar o React
 * desmontar a árvore inteira — que é o que produz a tela em branco.
 *
 * Precisa ser classe: o React não expõe esse ciclo de vida em hooks.
 */
export class LimiteErro extends Component<
  { children: ReactNode },
  { erro: Error | null }
> {
  state: { erro: Error | null } = { erro: null };

  static getDerivedStateFromError(erro: Error) {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error("erro de renderização:", erro, info.componentStack);
  }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <aside className="recorte">
        <h2>Algo quebrou</h2>
        <p className="aviso">{this.state.erro.message}</p>
        <button
          type="button"
          className="opcao largo"
          onClick={() => this.setState({ erro: null })}
        >
          Tentar de novo
        </button>
      </aside>
    );
  }
}
