namespace Orion.Api.Data;

/// <summary>
/// Linha da tabela de "Contas pessoais e Calendário" (de cada pessoa): data, descrição e valor. Os dias com linha
/// ficam em vermelho no calendário e aparecem em "Datas e lembretes" na tela inicial.
/// </summary>
public class AgendaItem
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UsuarioId { get; set; }
    public Usuario? Usuario { get; set; }

    public DateOnly Data { get; set; }

    public string Descricao { get; set; } = "";

    /// <summary>Valor em R$ (opcional).</summary>
    public decimal? Valor { get; set; }

    /// <summary>Valor total em R$ (opcional), digitado pela própria pessoa.</summary>
    public decimal? ValorTotal { get; set; }

    /// <summary>Ordem das linhas dentro do mesmo dia (a ordem em que foram digitadas).</summary>
    public int Ordem { get; set; }

    public DateTime CriadoEm { get; set; } = DateTime.UtcNow;
}
