using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

public class Address
{
    [Required] public string? City { get; set; }
    [Required, Display(Name = "Confirm city")] [Compare(nameof(City))] public string? ConfirmCity { get; set; }
}

[IgnoreAntiforgeryToken]
public class IndexModel : PageModel
{
    [BindProperty] [Required] [StringLength(20, MinimumLength = 3)] public string? Name { get; set; }
    [BindProperty] [Required] [EmailAddress] public string? Email { get; set; }
    [BindProperty] [Required] [DataType(DataType.Password)] public string? Password { get; set; }
    [BindProperty] [Compare(nameof(Password))] [DataType(DataType.Password)] public string? ConfirmPassword { get; set; }
    [BindProperty] [Range(18, 120)] public int Age { get; set; }
    [BindProperty] public int? Count { get; set; }
    [BindProperty] public decimal Price { get; set; }
    [BindProperty] [RegularExpression(@"^[A-Z]{3}$", ErrorMessage = "Three capital letters.")] public string? Code { get; set; }
    [BindProperty] [Url] public string? Website { get; set; }
    [BindProperty] [CreditCard] public string? Card { get; set; }
    [BindProperty] [Phone] public string? Phone { get; set; }
    [BindProperty] [MinLength(2)] public string? Nick { get; set; }
    [BindProperty] [MaxLength(5)] public string? Short { get; set; }
    [BindProperty] [FileExtensions(Extensions = "png,jpg")] public string? Avatar { get; set; }
    [BindProperty] public bool AcceptTerms { get; set; }
    [BindProperty] [Required] public string? Color { get; set; }
    [BindProperty] [DataType(DataType.Date)] public DateTime Birthday { get; set; }
    [BindProperty] [Remote("CheckUser", "Users", AdditionalFields = nameof(Email))] public string? UserName { get; set; }
    [BindProperty] public Address Address { get; set; } = new();
    public void OnGet() {}
    public IActionResult OnPost() => Page();
}
