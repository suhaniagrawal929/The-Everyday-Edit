
// 1. Check whether the user is an authorised admin
async function checkAdmin() {
    const { data: { user }, error } =
        await supabaseClient.auth.getUser();

    if (error || !user) {
        window.location.href = "admin.html";
        return false;
    }

    const { data: isAdmin, error: adminError } =
        await supabaseClient.rpc("is_admin");

    if (adminError || !isAdmin) {
        await supabaseClient.auth.signOut();
        window.location.href = "admin.html";
        return false;
    }

    return true;
}


// 2. Load categories from Supabase
async function loadCategories() {
    const { data, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("name");

    if (error) {
        console.error("Category loading error:", error.message);
        document.getElementById("categories-container").textContent =
            "Could not load categories.";
        return;
    }

    displayCategories(data);
    loadParentCategories(data);
}


// 3. Display categories on the page

function displayCategories(categories) {
    const container = document.getElementById("categories-container");

    container.innerHTML = "";

    if (categories.length === 0) {
        container.textContent = "No categories added yet.";
        return;
    }

    categories.forEach(category => {
        const parent = categories.find(
            item => item.id === category.parent_id
        );

        const item = document.createElement("div");
        item.className = "category-item";

        const name = document.createElement("strong");
        name.textContent = category.name;

        const type = document.createElement("p");
        type.textContent = parent
            ? "Subcategory of " + parent.name
            : "Main Category";

        if (category.image_url) {
            const image = document.createElement("img");
            image.src = category.image_url;
            image.alt = category.name;
            image.className = "category-image";
            item.appendChild(image);
        }

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "edit-button";

        editButton.addEventListener("click", function() {
            editCategory(category);
        });

        const deleteButton = document.createElement("button");
deleteButton.textContent = "Delete";
deleteButton.className = "delete-button";

deleteButton.addEventListener("click", function() {
    deleteCategory(category);
});

item.appendChild(name);
item.appendChild(type);
item.appendChild(editButton);
item.appendChild(deleteButton);

container.appendChild(item);
    });
}



// 4. Fill the parent category dropdown
function loadParentCategories(categories) {
    const dropdown =
        document.getElementById("parent-category");

    dropdown.innerHTML =
        '<option value="">Main Category</option>';

    categories
        .filter(category => category.parent_id === null)
        .forEach(category => {
            const option = document.createElement("option");
            option.value = category.id;
            option.textContent = category.name;

            dropdown.appendChild(option);
        });
}


// 5. Upload an image to Supabase Storage
async function uploadCategoryImage(file) {
    const fileExtension = file.name.split(".").pop();
    const fileName =
        Date.now() + "-" + Math.random().toString(36).slice(2) +
        "." + fileExtension;

    const filePath = "categories/" + fileName;

    const { error } = await supabaseClient.storage
        .from("store-images")
        .upload(filePath, file);

    if (error) {
        throw error;
    }

    const { data } = supabaseClient.storage
        .from("store-images")
        .getPublicUrl(filePath);

    return data.publicUrl;
}


// 6. Add a new category
document.getElementById("category-form")
    .addEventListener("submit", async function(event) {

        event.preventDefault();

        const message =
            document.getElementById("category-message");

        const name =
            document.getElementById("category-name").value.trim();

        const parentId =
            document.getElementById("parent-category").value;

        const imageFile =
            document.getElementById("category-image").files[0];

        message.textContent = "Saving category...";

        try {
            let imageUrl = null;

            if (imageFile) {
                if (imageFile.size > 5 * 1024 * 1024) {
                    throw new Error("Image must be smaller than 5 MB.");
                }

                if (!["image/jpeg", "image/png", "image/webp"]
                    .includes(imageFile.type)) {
                    throw new Error("Use JPG, PNG or WebP images only.");
                }

                imageUrl = await uploadCategoryImage(imageFile);
            }

            const { error } = await supabaseClient
                .from("categories")
                .insert({
                    name: name,
                    parent_id: parentId ? Number(parentId) : null,
                    image_url: imageUrl
                });

            if (error) {
                throw error;
            }

            message.textContent = "Category added successfully!";

            document.getElementById("category-form").reset();

            await loadCategories();

        } catch (error) {
            console.error(error);
            message.textContent = "Error: " + error.message;
        }
    });


async function editCategory(category) {
    const newName = prompt("Enter the new category name:", category.name);

    if (newName === null) return;

    if (newName.trim() === "") {
        alert("Category name cannot be empty.");
        return;
    }

    const { error } = await supabaseClient
        .from("categories")
        .update({ name: newName.trim() })
        .eq("id", category.id);

    if (error) {
        alert("Could not update category: " + error.message);
        return;
    }

    alert("Category updated successfully!");
    await loadCategories();
}


async function deleteCategory(category) {
    const confirmDelete = confirm(
        "Are you sure you want to delete '" + category.name + "'?"
    );

    if (!confirmDelete) return;

    const { error } = await supabaseClient
        .from("categories")
        .delete()
        .eq("id", category.id);

    if (error) {
        alert("Could not delete category: " + error.message);
        return;
    }

    alert("Category deleted successfully!");
    await loadCategories();
}


// 7. Logout
document.getElementById("logout-button")
    .addEventListener("click", async function() {
        await supabaseClient.auth.signOut();
        window.location.href = "admin.html";
    });


// 8. Start the page
async function startCategoriesPage() {
    const isAdmin = await checkAdmin();

    if (!isAdmin) return;

    await loadCategories();
}

startCategoriesPage();
