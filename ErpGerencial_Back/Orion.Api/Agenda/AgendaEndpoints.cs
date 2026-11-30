using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Orion.Api.Auth;
using Orion.Api.Data;

namespace Orion.Api.Agenda;

public record AgendaItemRequest(DateOnly Data, string? Descricao, decimal? Valor, decimal? ValorTotal = null);

public record AgendaItemDto(Guid Id, DateOnly Data, string Descricao, decimal? Valor, decimal? ValorTotal);

/// <summary>A agenda inteira da pessoa: as linhas da tabela (por data) e o bloco de notas.</summary>
public record AgendaDto(List<AgendaItemDto> Itens, string Rascunho);

public record RascunhoRequest(string? Texto);

/// <summary>
/// "Contas pessoais e Calendário": tabela de datas, descrições e valores e o bloco "Rascunho", de cada pessoa (cada
/// usuário vê só a sua). A página salva sozinha enquanto se digita. A tela inicial mostra as linhas em "Datas e lembretes".
/// </summary>
public static class AgendaEndpoints
{
    private const int ItensMaximo = 2000;
    private const int DescricaoMaximo = 200;
    private const int RascunhoMaximo = 5000;

    public static void MapAgendaEndpoints(this WebApplication app)
    {
        var grupo = app.MapGroup("/api/agenda").RequireAuthorization();
        grupo.MapGet("/", Obter);
        grupo.MapPut("/itens", SalvarItens);
        grupo.MapPut("/rascunho", SalvarRascunho);
    }

    private static async Task<IResult> Obter(ClaimsPrincipal user, OrionDbContext db)
    {
        var usuario = await UsuarioAtual.Carregar(user, db);
        if (usuario is null) return Results.Unauthorized();
        return Results.Ok(new AgendaDto(await Itens(db, usuario.Id), usuario.Rascunho ?? ""));
    }

    /// <summary>Substitui todas as linhas da pessoa pelas que vieram (linhas sem descrição e sem valores são ignoradas).</summary>
    private static async Task<IResult> SalvarItens(List<AgendaItemRequest>? req, ClaimsPrincipal user, OrionDbContext db)
    {
        var usuario = await UsuarioAtual.Carregar(user, db);
        if (usuario is null) return Results.Unauthorized();

        var linhas = (req ?? [])
            .Select(l => l with { Descricao = l.Descricao?.Trim() ?? "" })
            .Where(l => l.Descricao!.Length > 0 || l.Valor is not null || l.ValorTotal is not null)
            .ToList();
        var erros = new Dictionary<string, string[]>();
        if (linhas.Count > ItensMaximo) erros["itens"] = [$"No máximo {ItensMaximo} linhas"];
        else if (linhas.Any(l => l.Descricao!.Length > DescricaoMaximo))
            erros["itens"] = [$"Descrição com no máximo {DescricaoMaximo} letras"];
        else if (linhas.Any(l => l.Valor is < -999_999_999_999m or > 999_999_999_999m
                                 || l.ValorTotal is < -999_999_999_999m or > 999_999_999_999m))
            erros["itens"] = ["Valor muito alto"];
        else if (linhas.Any(l => l.Data.Year is < 2000 or > 2100)) erros["itens"] = ["Data inválida"];
        if (erros.Count > 0) return Results.ValidationProblem(erros);

        await using var transacao = await db.Database.BeginTransactionAsync();
        await db.AgendaItens.Where(a => a.UsuarioId == usuario.Id).ExecuteDeleteAsync();
        db.AgendaItens.AddRange(linhas.Select((l, i) => new AgendaItem
        {
            UsuarioId = usuario.Id,
            Data = l.Data,
            Descricao = l.Descricao!,
            Valor = l.Valor is { } v ? Math.Round(v, 2) : null,
            ValorTotal = l.ValorTotal is { } t ? Math.Round(t, 2) : null,
            Ordem = i,
        }));
        await db.SaveChangesAsync();
        await transacao.CommitAsync();
        return Results.Ok(await Itens(db, usuario.Id));
    }

    private static async Task<IResult> SalvarRascunho(RascunhoRequest req, ClaimsPrincipal user, OrionDbContext db)
    {
        var usuario = await UsuarioAtual.Carregar(user, db);
        if (usuario is null) return Results.Unauthorized();
        var texto = req.Texto ?? "";
        if (texto.Length > RascunhoMaximo)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["texto"] = [$"Máximo de {RascunhoMaximo} letras"] });
        usuario.Rascunho = texto.Trim().Length == 0 ? null : texto;
        await db.SaveChangesAsync();
        return Results.Ok(new { rascunho = usuario.Rascunho ?? "" });
    }

    private static Task<List<AgendaItemDto>> Itens(OrionDbContext db, Guid usuarioId) =>
        db.AgendaItens.Where(a => a.UsuarioId == usuarioId)
            .OrderBy(a => a.Data).ThenBy(a => a.Ordem)
            .Select(a => new AgendaItemDto(a.Id, a.Data, a.Descricao, a.Valor, a.ValorTotal))
            .ToListAsync();
}
